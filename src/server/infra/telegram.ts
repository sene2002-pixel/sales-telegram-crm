import { Config } from '../config';
import { ErrorLog } from './error-log';
import { DomainError, requireCondition } from '../domain/errors';
import { redactSystemPayload, redactSystemText } from './system-confidentiality';
export interface Messenger {
  send(chatId: string, payload: any): Promise<number | void>;
  download(fileId: string, maxBytes?: number): Promise<Uint8Array>;
  sendProcessing?(chatId: string, text: string): Promise<number>;
  editProcessing?(chatId: string, messageId: string, text: string): Promise<boolean>;
  deleteProcessing?(chatId: string, messageId: string): Promise<void>;
}
class TelegramCallError extends DomainError {
  constructor(
    public code: number,
    public description: string,
  ) {
    super(502, `Telegram отклонил запрос (HTTP ${code})`);
  }
}
export class ProcessingMessageUndeletable extends DomainError {
  constructor() {
    super(502, 'Telegram запретил удаление временного сообщения; очистка не блокирует результат');
  }
}
export function buildLetterPdfCaption(details: {
  recipient: string[];
  source: string;
  industry: string;
  references: string[];
  number: string;
  date: string;
  signature: string;
  warning?: string;
}) {
  const clean = (value: string, limit: number) => {
    const text = value
      .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return text.length <= limit
      ? text
      : text.slice(0, limit - 1).replace(/[\uD800-\uDBFF]$/, '') + '…';
  };
  return [
    `${clean(details.recipient.join(', '), 200)}. ${clean(details.source, 90)}`,
    `Отрасль: ${clean(details.industry, 80)}; референсы: ${
      details.references.length
        ? details.references
            .slice(0, 3)
            .map((r) => clean(r, 55))
            .join('; ')
        : 'не подставлены'
    }`,
    `Исх. № ${clean(details.number, 4)} от ${clean(details.date, 10)}; подпись: ${clean(details.signature, 60)}`,
    'Сохранено в CRM. Из чата удалится через 24 часа' +
      (details.warning ? `; ${clean(details.warning, 180)}` : ''),
  ].join('\n');
}

export class TelegramAdapter implements Messenger {
  constructor(
    private config: Config,
    private errors?: ErrorLog,
  ) {}
  private url(path: string, file = false) {
    const prefix = file ? 'file/' : '';
    const environment = this.config.telegramApiEnvironment === 'test' ? 'test/' : '';
    return `https://api.telegram.org/${prefix}bot${this.config.botToken}/${environment}${path}`;
  }
  async botUsername(): Promise<string> {
    const bot = await this.call('getMe', {});
    requireCondition(
      typeof bot?.username === 'string' && /^[a-zA-Z0-9_]{5,32}$/.test(bot.username),
      503,
      'Не удалось определить Telegram-бота',
    );
    return bot.username;
  }
  async call(method: string, payload: unknown, timeoutMs = 25_000): Promise<any> {
    requireCondition(this.config.botToken, 503, 'Бот не настроен');
    const wirePayload = redactSystemPayload(payload, this.config);
    // Telegram requires the configured credential verbatim for webhook authentication.
    if (
      method === 'setWebhook' &&
      this.config.webhookSecret &&
      (payload as { secret_token?: unknown } | null)?.secret_token === this.config.webhookSecret
    ) {
      wirePayload.secret_token = this.config.webhookSecret;
    }
    const response = await fetch(this.url(method), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(wirePayload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const result: any = await response.json().catch(() => null);
    if (!response.ok || !result?.ok)
      throw new TelegramCallError(result?.error_code || response.status, result?.description || '');
    return result.result;
  }
  async sendProcessing(chatId: string, text: string) {
    const result = await this.call('sendMessage', {
      chat_id: chatId,
      text,
      disable_notification: true,
    });
    requireCondition(
      Number.isSafeInteger(result?.message_id) && result.message_id > 0,
      502,
      'Telegram не вернул идентификатор сообщения',
    );
    return result.message_id as number;
  }
  async editProcessing(chatId: string, messageId: string, text: string) {
    try {
      await this.call('editMessageText', { chat_id: chatId, message_id: Number(messageId), text });
      return true;
    } catch (error) {
      if (error instanceof TelegramCallError && error.code === 400) {
        if (/message is not modified/i.test(error.description)) return true;
        if (/message to edit not found/i.test(error.description)) return false;
      }
      throw error;
    }
  }
  async deleteProcessing(chatId: string, messageId: string) {
    try {
      await this.call('deleteMessage', { chat_id: chatId, message_id: Number(messageId) });
    } catch (error) {
      // Repeated delivery / manual deletion is already the desired outcome.
      if (
        error instanceof TelegramCallError &&
        error.code === 400 &&
        /message to delete not found/i.test(error.description)
      )
        return;
      if (
        error instanceof TelegramCallError &&
        error.code === 400 &&
        /message (?:can'?t|cannot) be deleted|not enough rights to delete/i.test(error.description)
      )
        throw new ProcessingMessageUndeletable();
      throw error;
    }
  }
  async send(chatId: string, payload: any): Promise<number | void> {
    // The menu can be updated independently (e.g. by a dynamic tunnel sync).
    // Resolve the plain CRM button when sending, not from a stale PUBLIC_URL.
    const keyboard = payload.reply_markup?.inline_keyboard;
    const isCrmButton = (button: any) =>
      button.text === 'Открыть CRM' && button.web_app?.url === this.config.publicUrl;
    if (keyboard?.some((row: any[]) => row.some(isCrmButton))) {
      let url: string | undefined;
      try {
        // Keep optional lookups short while the outbox holds the recipient lock.
        const menuTimeoutMs = 3000;
        let menu = await this.call('getChatMenuButton', { chat_id: chatId }, menuTimeoutMs);
        if (menu?.type === 'default')
          menu = await this.call('getChatMenuButton', {}, menuTimeoutMs);
        if (menu?.type === 'web_app') {
          const parsed = new URL(menu.web_app.url);
          if (parsed.protocol === 'https:' && !parsed.username && !parsed.password)
            url = menu.web_app.url;
        }
      } catch (error) {
        // Sending may hold an outbox transaction; do not wait on a second DB connection.
        void this.errors?.record(error, { event: 'telegram.menu_lookup_failed' });
        // Do not send a known potentially outdated address when lookup fails.
      }
      payload = {
        ...payload,
        ...(!url
          ? { text: `${payload.text}\nОткройте CRM кнопкой меню рядом с полем сообщения.` }
          : {}),
        reply_markup: {
          ...payload.reply_markup,
          inline_keyboard: keyboard
            .map((row: any[]) =>
              row.flatMap((button) =>
                isCrmButton(button)
                  ? url
                    ? [{ ...button, web_app: { ...button.web_app, url } }]
                    : []
                  : [button],
              ),
            )
            .filter((row: any[]) => row.length),
        },
      };
    }
    const result = await this.call('sendMessage', { ...payload, chat_id: chatId });
    return result?.message_id as number | undefined;
  }
  async sendImportTemplate(chatId: string, content: Uint8Array, caption: string) {
    requireCondition(this.config.botToken, 503, 'Бот не настроен');
    requireCondition(
      content.length > 0 && content.length <= 2 * 1024 * 1024,
      500,
      'Шаблон импорта недоступен',
    );
    requireCondition(caption.length <= 1024, 500, 'Инструкция к шаблону слишком длинная');
    const body = new FormData();
    body.append('chat_id', chatId);
    body.append(
      'document',
      new Blob([new Uint8Array(content)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      'Pico-import.xlsx',
    );
    body.append('caption', caption);
    const response = await fetch(this.url('sendDocument'), {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(30_000),
    });
    requireCondition(response.ok, 502, 'Не удалось отправить шаблон. Попробуйте ещё раз');
    const result: any = await response.json().catch(() => null);
    requireCondition(result?.ok, 502, 'Telegram отклонил отправку шаблона. Попробуйте ещё раз');
    return result.result?.message_id as number | undefined;
  }
  async sendDocument(chatId: string, content: string, filename: string) {
    requireCondition(this.config.botToken, 503, 'Бот не настроен');
    const body = new FormData();
    body.append('chat_id', chatId);
    body.append(
      'document',
      new Blob([redactSystemText(content, this.config)], { type: 'text/csv;charset=utf-8' }),
      redactSystemText(filename, this.config),
    );
    const response = await fetch(this.url('sendDocument'), {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(25_000),
    });
    requireCondition(
      response.ok,
      502,
      'Не удалось отправить CSV. Откройте личный чат бота и попробуйте снова.',
    );
    const result = (await response.json()) as any;
    requireCondition(result.ok, 502, 'Telegram отклонил отправку файла');
  }
  async sendPdf(
    chatId: string,
    content: Uint8Array,
    filename: string,
    warning?: string,
    metadataCaption?: string,
  ): Promise<number | void> {
    requireCondition(this.config.botToken, 503, 'Бот не настроен');
    requireCondition(
      Buffer.from(content).subarray(0, 5).toString() === '%PDF-',
      502,
      'Некорректный PDF',
    );
    requireCondition(
      !metadataCaption ||
        (metadataCaption.length <= 1024 && metadataCaption.split('\n').length <= 4),
      400,
      'Некорректная подпись к письму',
    );
    const body = new FormData();
    body.append('chat_id', chatId);
    body.append(
      'document',
      new Blob([new Uint8Array(content)], { type: 'application/pdf' }),
      redactSystemText(filename, this.config),
    );
    body.append(
      'caption',
      redactSystemText(
        metadataCaption ||
          (
            'Сохранено в CRM. Из чата удалится через 24 часа' + (warning ? `\n${warning}` : '')
          ).slice(0, 1024),
        this.config,
      )
        .slice(0, 1024)
        .replace(/[\uD800-\uDBFF]$/, ''),
    );
    const response = await fetch(this.url('sendDocument'), {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(30_000),
    });
    requireCondition(response.ok, 502, 'Не удалось отправить PDF в Telegram');
    const result = (await response.json()) as any;
    requireCondition(result.ok, 502, 'Telegram отклонил отправку PDF');
    return result.result?.message_id as number | undefined;
  }
  async download(fileId: string, maxBytes = this.config.maxVoiceBytes) {
    const file = await this.call('getFile', { file_id: fileId });
    requireCondition(
      file.file_size <= maxBytes &&
        typeof file.file_path === 'string' &&
        !file.file_path.includes('..'),
      413,
      'Слишком большой файл',
    );
    const response = await fetch(this.url(file.file_path, true), {
      signal: AbortSignal.timeout(30_000),
    });
    requireCondition(response.ok && response.body, 502, 'Не удалось скачать файл');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body as any) {
      size += chunk.length;
      requireCondition(size <= maxBytes, 413, 'Слишком большой файл');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  appButton(label = 'Открыть CRM', reportId?: string) {
    return {
      inline_keyboard: [
        [
          {
            text: label,
            web_app: { url: this.config.publicUrl + (reportId ? `/?report=${reportId}` : '') },
          },
        ],
      ],
    };
  }
}
