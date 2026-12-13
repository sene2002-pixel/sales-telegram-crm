import { HoldingMemberChoice, NewHoldingMembers, NewMemberCompany } from './NewHoldingMembers';
import { PicoNumberInput } from './PicoNumberInput';
import './company-form.css';
import { GrowingTextarea } from './GrowingTextarea';
import { companyDisplayName } from '../shared/company-display-name';
import { createPortal } from 'react-dom';
import { useState, useEffect, useRef, FormEvent, ReactNode } from 'react';
import {
  CompanyData,
  InitialHoldingMember,
  companySchema,
  contactSchema,
  segments,
  stages,
  divisions,
  primarySegments,
  primaryDivisions,
  divisionLabels,
  projectSupplyTypes,
  projectServiceTypes,
  labels,
  CrmRecord,
  RecordKind,
  Company,
  recordSchemas,
  taskTypes,
  taskTypeLabels,
} from '../shared/contracts';
import { today, api, money } from './api';
import { Chips, ClientPicker, PickerRow, fromMillions, millionValue } from './FormWidgets';
export { Chips, ClientPicker } from './FormWidgets';
import { Icon } from './Icons';
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Select({
  value,
  onChange,
  options,
  empty,
}: {
  value: string;
  onChange: (v: string) => void;
  options: readonly string[];
  empty?: string;
}) {
  return (
    <select aria-label={empty} value={value} onChange={(e) => onChange(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((v) => (
        <option key={v} value={v}>
          {taskTypeLabels[v] || labels[v] || v}
        </option>
      ))}
    </select>
  );
}
let modalScrollLockCount = 0;
let bodyOverflowBeforeModals = '';

export function Modal({
  initialFocusRef,
  dialogRole = 'dialog',
  descriptionId,
  closeDisabled = false,
  titleIcon,
  sheet = false,
  showHandle = true,
  swipeToClose = false,
  className = '',
  hideHeader = false,
  title,
  onClose,
  children,
}: {
  initialFocusRef?: { readonly current: HTMLElement | null };
  dialogRole?: 'dialog' | 'alertdialog';
  descriptionId?: string;
  closeDisabled?: boolean;
  titleIcon?: ReactNode;
  sheet?: boolean;
  showHandle?: boolean;
  swipeToClose?: boolean;
  className?: string;
  hideHeader?: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    if (modalScrollLockCount === 0) bodyOverflowBeforeModals = document.body.style.overflow;
    modalScrollLockCount++;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current!;
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ),
      ).filter(
        (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible',
      );
    (initialFocusRef?.current || focusable()[0] || dialog).focus();
    const onKey = (event: KeyboardEvent) => {
      if (
        document.querySelectorAll('[data-pico-modal]')[
          document.querySelectorAll('[data-pico-modal]').length - 1
        ] !== dialog
      )
        return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
      if (event.key === 'Tab') {
        const elements = focusable(),
          first = elements[0],
          last = elements[elements.length - 1];
        if (!first) {
          event.preventDefault();
          dialog.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last!.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    const back = window.Telegram?.WebApp?.BackButton;
    const onBack = () => {
      const dialogs = document.querySelectorAll('[data-pico-modal]');
      if (dialogs[dialogs.length - 1] === dialog) closeRef.current();
    };
    back?.show();
    back?.onClick(onBack);
    return () => {
      back?.offClick(onBack);
      if (Array.from(document.querySelectorAll('[data-pico-modal]')).some((el) => el !== dialog))
        back?.show();
      else back?.hide();
      modalScrollLockCount--;
      if (modalScrollLockCount === 0) document.body.style.overflow = bodyOverflowBeforeModals;
      document.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, []);
  return createPortal(
    <div
      className={'modal-backdrop' + (sheet ? ' client-sheet-backdrop' : '')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        className={'modal' + (sheet ? ' client-sheet' : '') + (className ? ' ' + className : '')}
        role={dialogRole}
        data-pico-modal="true"
        aria-modal="true"
        aria-label={title}
        aria-describedby={descriptionId}
        onPointerDown={(event) => {
          if (!swipeToClose || closeDisabled || !(event.target instanceof Element)) return;
          if (
            event.target.closest('.client-sheet-handle, .section-head') &&
            !event.target.closest('button')
          ) {
            swipeStart.current = { x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }
        }}
        onPointerUp={(event) => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (
            start &&
            !closeDisabled &&
            event.clientY - start.y > 60 &&
            event.clientY - start.y > Math.abs(event.clientX - start.x)
          )
            onClose();
        }}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
      >
        {sheet && showHandle && <div className="client-sheet-handle" aria-hidden="true" />}
        {!hideHeader && (
          <div className="section-head">
            <h2 className={titleIcon ? 'pico-modal-icon-title' : undefined}>
              {titleIcon}
              <span className="pico-modal-title-text">{title}</span>
            </h2>
            <button
              type="button"
              className="icon"
              onClick={onClose}
              disabled={closeDisabled}
              aria-label="Закрыть"
            >
              <Icon name="close" />
            </button>
          </div>
        )}
        {sheet ? <div className="client-sheet-body">{children}</div> : children}
      </section>
    </div>,
    document.body,
  );
}
export function NewDirectionEditor({
  initial,
  onSave,
  onClose,
}: {
  initial?: { division: string; amount: number };
  onSave: (value: { division: string; amount: number }) => Promise<void>;
  onClose: () => void;
}) {
  const [division, setDivision] = useState(initial?.division || ''),
    [amount, setAmount] = useState(millionValue(initial?.amount)),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal title="Новое направление" onClose={onClose}>
      <form
        className="pico-compact-form"
        onSubmit={async (e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          setError('');
          const value = fromMillions(amount);
          if (!division || value == null || !Number.isFinite(value) || value < 0) {
            setError('Выберите направление и укажите сумму');
            return;
          }
          setBusy(true);
          try {
            await onSave({ division, amount: value });
            onClose();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Chips
          label="Направление"
          options={
            initial?.division === 'drives' ? [...primaryDivisions, 'drives'] : primaryDivisions
          }
          value={division}
          onChange={setDivision}
        />
        <Field label="Потенциал, млн ₽">
          <input
            required
            type="number"
            min="0"
            max="1000000"
            step="any"
            value={amount}
            placeholder="Потребность на год, например 150"
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <p className="muted">Годовая потребность клиента. Сумма сохраняется в рублях.</p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {busy ? 'Сохраняем…' : 'Добавить направление'}
        </button>
      </form>
    </Modal>
  );
}
export type InitialCompanyContact = {
  id?: string;
  version?: number;
  name: string;
  role: string;
  phone: string;
  email: string;
};
export type CompanyFormCloseState = { dirty: boolean; busy: boolean };
export type CompanyFormCloseGuard = (() => CompanyFormCloseState) | null;
const companyEquipmentLabels: Record<string, string> = { ...divisionLabels, cells: 'КСО (КРУ)' };

export function CompanyForm({
  initial,
  initialContacts,
  onSave,
  onCloseGuard,
  holdings = [],
  memberChoices = [],
}: {
  initial?: CompanyData;
  initialContacts?: InitialCompanyContact[];
  onCloseGuard?: (guard: CompanyFormCloseGuard) => void;
  holdings?: Company[];
  memberChoices?: Company[];
  onSave: (
    data: CompanyData & {
      initialContacts?: InitialCompanyContact[];
      initialMembers?: InitialHoldingMember[];
    },
  ) => Promise<void>;
}) {
  const [data, setData] = useState<CompanyData>(
    initial
      ? companySchema.strip().parse(initial)
      : { ...companySchema.parse({ name: 'Новый клиент' }), name: '' },
  );
  const [contacts, setContacts] = useState<InitialCompanyContact[]>(
    initialContacts?.length ? initialContacts : [{ name: '', role: '', phone: '', email: '' }],
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const creatingHolding = !initial && data.segment === 'holding';
  const [members, setMembers] = useState<HoldingMemberChoice[]>([]);
  const [memberDraft, setMemberDraft] = useState<NewMemberCompany | null>(null);
  const memberDraftHasInput = !!(memberDraft?.inn || memberDraft?.name || memberDraft?.city);
  const baseline = useRef(JSON.stringify({ data, contacts }));
  const closeState = useRef<CompanyFormCloseState>({ dirty: false, busy: false });
  closeState.current.dirty =
    JSON.stringify({ data, contacts }) !== baseline.current ||
    members.length > 0 ||
    memberDraftHasInput;
  useEffect(() => {
    onCloseGuard?.(() => closeState.current);
    return () => onCloseGuard?.(null);
  }, [onCloseGuard]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const update = (key: keyof CompanyData, value: any) =>
    setData((current) => ({ ...current, [key]: value }));
  const [equipmentDirty, setEquipmentDirty] = useState(false);
  const divisionTotal = Object.values(data.divisions).reduce(
    (sum, amount) => sum + (amount || 0),
    0,
  );
  const savedPotential = equipmentDirty
    ? Object.keys(data.divisions).length
      ? divisionTotal
      : null
    : initial
      ? initial.potential
      : Object.keys(data.divisions).length
        ? divisionTotal
        : null;
  const total = savedPotential ?? 0;
  const categoryOptions: readonly string[] =
    initial && !primarySegments.includes(initial.segment as (typeof primarySegments)[number])
      ? [...primarySegments, initial.segment]
      : primarySegments;
  const inputError = (key: string) =>
    fieldErrors[key] ? (
      <span className="error company-field-error" role="alert" id={'company-error-' + key}>
        {fieldErrors[key]}
      </span>
    ) : null;
  return (
    <form
      ref={formRef}
      className="pico-compact-form company-form"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (closeState.current.busy) return;
        setError('');
        setFieldErrors({});
        const parsed = companySchema.safeParse({
          ...data,
          inn: creatingHolding ? '' : data.inn,
          potential: savedPotential,
        });
        const parsedContacts = contacts.map((contact) =>
          [contact.name, contact.role, contact.phone, contact.email].some((value) => value.trim())
            ? contactSchema.safeParse({
                name: contact.name,
                role: contact.role,
                phone: contact.phone,
                email: contact.email,
              })
            : null,
        );
        const errors: Record<string, string> = {};
        if (!parsed.success)
          for (const issue of parsed.error.issues) {
            const key = String(issue.path[0]);
            errors[key] =
              (
                {
                  name: 'Укажите название клиента (до 200 символов)',
                  inn: 'Введите корректный ИНН из 10 или 12 цифр',
                  city: 'Город — не более 150 символов',
                  divisions: 'Введите суммы от 0 до 1 000 000 млн ₽',
                  potential: 'Общий потенциал не должен превышать 1 000 000 млн ₽',
                  website: 'Проверьте адрес сайта',
                } as Record<string, string>
              )[key] || issue.message;
          }
        parsedContacts.forEach((result, index) => {
          if (result && !result.success)
            for (const issue of result.error.issues)
              errors[`contact-${index}-${String(issue.path[0])}`] =
                (
                  {
                    name: 'Укажите ФИО контакта (до 200 символов)',
                    email: 'Проверьте email контакта',
                    phone: 'Телефон — не более 100 символов',
                    role: 'Должность — не более 200 символов',
                  } as Record<string, string>
                )[String(issue.path[0])] || issue.message;
        });
        if (Object.keys(errors).length) {
          setFieldErrors(errors);
          requestAnimationFrame(() => {
            const field = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
            field?.closest('details')?.setAttribute('open', '');
            field?.focus();
            field?.scrollIntoView({ block: 'nearest' });
          });
          return;
        }
        if (!parsed.success) return;
        if (creatingHolding && memberDraftHasInput) {
          setError('Добавьте компанию в список или отмените её добавление.');
          formRef.current
            ?.querySelector('.new-holding-picker')
            ?.scrollIntoView({ block: 'nearest' });
          return;
        }
        closeState.current.busy = true;
        setBusy(true);
        try {
          await onSave({
            ...parsed.data,
            ...(creatingHolding && members.length
              ? {
                  initialMembers: members.map(({ id, version, inn, name, city }) =>
                    id !== undefined ? { id, version } : { name, inn, city },
                  ),
                }
              : {}),
            initialContacts: parsedContacts.flatMap((result, index) => {
              if (!result) return [];
              if (!result.success) throw new Error('Проверьте контакты');
              const original = contacts[index];
              return [
                {
                  ...result.data,
                  ...(original?.id ? { id: original.id, version: original.version } : {}),
                },
              ];
            }),
          });
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Не удалось сохранить клиента');
        } finally {
          closeState.current.busy = false;
          setBusy(false);
        }
      }}
    >
      <div className="company-form-body">
        {(creatingHolding || data.segment !== 'holding') && (
          <Field label="ИНН">
            <input
              inputMode="numeric"
              aria-label="ИНН"
              value={creatingHolding ? memberDraft?.inn || '' : data.inn}
              placeholder="10 или 12 цифр"
              aria-invalid={!!fieldErrors.inn}
              aria-describedby={
                fieldErrors.inn
                  ? 'company-error-inn'
                  : creatingHolding
                    ? 'holding-inn-hint'
                    : undefined
              }
              disabled={creatingHolding && members.length >= 100}
              onChange={(e) =>
                creatingHolding
                  ? setMemberDraft((current) => ({
                      name: '',
                      city: '',
                      ...current,
                      inn: e.target.value,
                    }))
                  : update('inn', e.target.value)
              }
            />
            {creatingHolding && (
              <small id="holding-inn-hint">ИНН компании для добавления в холдинг</small>
            )}
            {inputError('inn')}
          </Field>
        )}
        <div className="pico-form-two">
          <Field label="Название">
            <GrowingTextarea
              singleLine
              aria-label="Название"
              value={data.name}
              placeholder="Компания"
              aria-invalid={!!fieldErrors.name}
              aria-describedby={fieldErrors.name ? 'company-error-name' : undefined}
              onChange={(e) => update('name', e.target.value)}
            />
            {inputError('name')}
          </Field>
          <Field label="Город">
            <input
              placeholder="Город"
              value={data.city}
              onChange={(e) => update('city', e.target.value)}
            />
            {inputError('city')}
          </Field>
        </div>
        <Chips
          label="Категория клиента"
          options={categoryOptions}
          value={data.segment}
          onChange={(value) => {
            setError('');
            if (
              !initial &&
              data.segment !== 'holding' &&
              value === 'holding' &&
              data.inn &&
              !memberDraft &&
              !members.some((member) => member.inn === data.inn)
            ) {
              setMemberDraft({ name: '', city: '', inn: data.inn });
            }
            setData((current) => ({
              ...current,
              segment: value as CompanyData['segment'],
              inn: initial && value === 'holding' ? '' : current.inn,
              holdingId: value === 'end_client' ? current.holdingId : null,
            }));
          }}
        />
        {creatingHolding && (
          <NewHoldingMembers
            choices={memberChoices}
            members={members}
            onChange={(next) => {
              setMembers(next);
              setError('');
            }}
            draft={memberDraft}
            onDraftChange={(next) => {
              setMemberDraft(next);
              setError('');
            }}
          />
        )}
        {data.segment === 'end_client' && (holdings.length > 0 || !!data.holdingId) && (
          <Field label="Холдинг">
            <select
              value={data.holdingId || ''}
              onChange={(e) => update('holdingId', e.target.value || null)}
            >
              <option value="">Без холдинга</option>
              {data.holdingId && !holdings.some((company) => company.id === data.holdingId) && (
                <option value={data.holdingId}>Текущий холдинг</option>
              )}
              {holdings
                .filter((company) => company.segment === 'holding' && !company.archived)
                .map((company) => (
                  <option key={company.id} value={company.id}>
                    {companyDisplayName(company.name)}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <details className="company-form-accordion">
          <summary>
            <span>Потенциал</span>
            {(savedPotential !== null || initial) && (
              <strong>
                {savedPotential === null ? 'Не указан' : `${millionValue(total)} млн ₽`}
              </strong>
            )}
            <Icon name="chevron-down-small" size={18} />
          </summary>
          <div className="company-equipment">
            <div className="company-equipment-head">
              <span>Оборудование</span>
              <span>млн ₽ в год</span>
            </div>
            {[
              ...primaryDivisions,
              ...(data.divisions.drives !== undefined ? ['drives' as const] : []),
            ].map((division) => (
              <label
                className={`company-equipment-row ${data.divisions[division] ? 'is-filled' : ''}`}
                key={division}
              >
                <span>{companyEquipmentLabels[division]}</span>
                <PicoNumberInput
                  placeholder="0"
                  label={companyEquipmentLabels[division]}
                  invalid={!!fieldErrors.divisions}
                  describedBy={fieldErrors.divisions ? 'company-error-divisions' : undefined}
                  value={
                    data.divisions[division] === undefined
                      ? ''
                      : millionValue(data.divisions[division]!)
                  }
                  onCommit={(raw) => {
                    setEquipmentDirty(true);
                    const next = { ...data.divisions };
                    if (raw === '') delete next[division];
                    else next[division] = fromMillions(raw) ?? 0;
                    update('divisions', next);
                  }}
                />
              </label>
            ))}
          </div>
          {inputError('divisions')}
          {inputError('potential')}
        </details>
        <details className="company-form-accordion">
          <summary>
            <span>Дополнительные поля</span>
            <Icon name="chevron-down-small" size={18} />
          </summary>
          <div className="company-extra">
            <Field label="Сайт">
              <input
                type="text"
                inputMode="url"
                placeholder="https://company.ru"
                aria-label="Сайт"
                value={data.website || ''}
                aria-invalid={!!fieldErrors.website}
                aria-describedby={fieldErrors.website ? 'company-error-website' : undefined}
                onChange={(e) => update('website', e.target.value)}
              />
              {inputError('website')}
            </Field>
            {
              <section className="company-contacts">
                {contacts.map((contact, index) => (
                  <fieldset key={index}>
                    {(['name', 'role', 'phone', 'email'] as const).map((key) => (
                      <Field
                        key={key}
                        label={
                          { name: 'Контакт', role: 'Должность', phone: 'Телефон', email: 'E-mail' }[
                            key
                          ]
                        }
                      >
                        {key === 'name' || key === 'role' ? (
                          <GrowingTextarea
                            singleLine
                            aria-label={key === 'name' ? 'Контакт' : 'Должность'}
                            placeholder={key === 'name' ? 'ФИО' : 'Должность'}
                            value={contact[key]}
                            aria-invalid={!!fieldErrors[`contact-${index}-${key}`]}
                            aria-describedby={
                              fieldErrors[`contact-${index}-${key}`]
                                ? `company-error-contact-${index}-${key}`
                                : undefined
                            }
                            onChange={(e) =>
                              setContacts((current) =>
                                current.map((entry, entryIndex) =>
                                  entryIndex === index
                                    ? { ...entry, [key]: e.target.value }
                                    : entry,
                                ),
                              )
                            }
                          />
                        ) : (
                          <input
                            type="text"
                            inputMode={key === 'phone' ? 'tel' : 'email'}
                            placeholder={key === 'phone' ? '+7' : 'name@company.ru'}
                            value={contact[key]}
                            aria-invalid={!!fieldErrors[`contact-${index}-${key}`]}
                            aria-describedby={
                              fieldErrors[`contact-${index}-${key}`]
                                ? `company-error-contact-${index}-${key}`
                                : undefined
                            }
                            onChange={(e) =>
                              setContacts((current) =>
                                current.map((entry, entryIndex) =>
                                  entryIndex === index
                                    ? { ...entry, [key]: e.target.value }
                                    : entry,
                                ),
                              )
                            }
                          />
                        )}
                        {inputError(`contact-${index}-${key}`)}
                      </Field>
                    ))}
                    {!contact.id &&
                      (contacts.length > 1 || Object.values(contact).some(Boolean)) && (
                        <button
                          type="button"
                          className="company-remove-contact"
                          onClick={() =>
                            setContacts((current) =>
                              current.filter((_, entryIndex) => entryIndex !== index),
                            )
                          }
                        >
                          Удалить контакт
                        </button>
                      )}
                  </fieldset>
                ))}
                <button
                  type="button"
                  className="pico-add-row"
                  disabled={contacts.length >= 20}
                  onClick={() =>
                    setContacts((current) => [
                      ...current,
                      { name: '', role: '', phone: '', email: '' },
                    ])
                  }
                >
                  <Icon name="plus" size={14} />
                  Ещё контакт
                </button>
              </section>
            }
            <Field label="Комментарий">
              <GrowingTextarea
                aria-label="Комментарий"
                className="company-comment"
                rows={3}
                value={data.notes}
                onChange={(e) => update('notes', e.target.value)}
              />
            </Field>
          </div>
        </details>
      </div>
      <div className="company-form-footer">
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? 'Сохраняем…' : initial ? 'Сохранить' : 'Сохранить клиента'}
        </button>
      </div>
    </form>
  );
}
type TaskData = {
  text: string;
  due: string | null;
  time: string | null;
  type: string;
  done: boolean;
  contactId: string | null;
};
type HomeTaskDraft = {
  initialType: (typeof taskTypes)[number];
  assigneeName: string;
};
const taskFormDate = new Intl.DateTimeFormat('ru-RU', {
  weekday: 'short',
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
});

function homeTaskDateLabel(due: string | null) {
  if (!due) return 'Не указана';
  const label = taskFormDate.format(new Date(due)).toLocaleLowerCase('ru-RU').replace(', ', ' ');
  return due === today() ? `Сегодня, ${label}` : label;
}

function TaskDescription({
  data,
  onChange,
  homeTask,
}: {
  data: TaskData;
  onChange: (data: TaskData) => void;
  homeTask?: HomeTaskDraft;
}) {
  return (
    <GrowingTextarea
      className="pico-task-textarea"
      aria-label={homeTask ? 'Что нужно сделать?' : 'Задача'}
      enterKeyHint={homeTask ? 'done' : undefined}
      onKeyDown={(event) => {
        if (
          homeTask &&
          event.key === 'Enter' &&
          !event.shiftKey &&
          !event.nativeEvent.isComposing &&
          event.nativeEvent.keyCode !== 229 &&
          document.documentElement.dataset.picoKeyboardOpen === 'true'
        ) {
          event.preventDefault();
          event.currentTarget
            .closest<HTMLElement>('[role="dialog"]')
            ?.focus({ preventScroll: true });
        }
      }}
      required
      maxLength={200}
      rows={3}
      value={data.text}
      placeholder={
        homeTask
          ? 'Что нужно сделать?'
          : 'Что нужно сделать? Например: «Позвонить в Газпром по КП на ячейки»'
      }
      onChange={(e) => onChange({ ...data, text: e.target.value })}
    />
  );
}

function TaskFields({
  data,
  onChange,
  contacts,
  projects,
  projectId,
  onProjectChange,
  clientRow,
  homeTask,
}: {
  data: TaskData;
  onChange: (data: TaskData) => void;
  contacts: CrmRecord[];
  projects: CrmRecord[];
  projectId: string;
  onProjectChange: (id: string) => void;
  clientRow?: ReactNode;
  homeTask?: HomeTaskDraft;
}) {
  const [projectOpen, setProjectOpen] = useState(false),
    [contactOpen, setContactOpen] = useState(false),
    [typeOpen, setTypeOpen] = useState(false);
  const typePicker = (
    <div className="pico-chip-field">
      {!homeTask && <div className="pico-field-heading">Тип задачи</div>}
      <div className="pico-chips">
        {taskTypes.map((type) => (
          <button
            type="button"
            key={type}
            aria-pressed={data.type === type}
            className={data.type === type ? 'active' : ''}
            onClick={() => {
              onChange({ ...data, type });
              setTypeOpen(false);
            }}
          >
            <Icon name={type} size={13} />
            {homeTask && type === 'reminder' ? 'Задача' : taskTypeLabels[type]}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <>
      <div className="pico-picker-box">
        <PickerRow label="Дата" icon="calendar">
          {homeTask && (
            <span className="pico-picker-value" aria-hidden="true">
              {homeTaskDateLabel(data.due)}
            </span>
          )}
          <input
            aria-label="Срок"
            type="date"
            value={data.due || ''}
            onChange={(e) => onChange({ ...data, due: e.target.value || null })}
          />
        </PickerRow>
        <PickerRow label="Время" icon="clock">
          {homeTask && (
            <span className="pico-picker-value" aria-hidden="true">
              {data.time || 'Не указано'}
            </span>
          )}
          <input
            aria-label="Время"
            type="time"
            value={data.time || ''}
            onChange={(e) => onChange({ ...data, time: e.target.value || null })}
          />
        </PickerRow>
        {homeTask && (
          <PickerRow
            label="Тип"
            icon="tasks"
            value={data.type === 'reminder' ? 'Задача' : taskTypeLabels[data.type]}
            expanded={typeOpen}
            onClick={() => setTypeOpen(!typeOpen)}
          />
        )}
        {homeTask && typeOpen && typePicker}
        {clientRow}
        <PickerRow
          label="Проект"
          icon="projects"
          value={projects.find((p) => p.id === projectId)?.data.name}
          onClick={() => setProjectOpen(!projectOpen)}
        />
        {projectOpen && (
          <div className="pico-inline-picker">
            <button
              type="button"
              aria-pressed={!projectId}
              onClick={() => {
                onProjectChange('');
                setProjectOpen(false);
              }}
            >
              Не выбран
            </button>
            {projects.map((p) => (
              <button
                type="button"
                key={p.id}
                aria-pressed={p.id === projectId}
                onClick={() => {
                  onProjectChange(p.id);
                  setProjectOpen(false);
                }}
              >
                {p.data.name}
                <Icon name={p.id === projectId ? 'check' : 'chevron-right'} size={14} />
              </button>
            ))}
          </div>
        )}
        {!homeTask && (
          <>
            <PickerRow
              label="Контакт"
              icon="contact"
              value={contacts.find((c) => c.id === data.contactId)?.data.name}
              onClick={() => setContactOpen(!contactOpen)}
            />
            {contactOpen && (
              <div className="pico-inline-picker">
                <button
                  type="button"
                  onClick={() => {
                    onChange({ ...data, contactId: null });
                    setContactOpen(false);
                  }}
                >
                  Не выбран
                </button>
                {contacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={c.id === data.contactId}
                    onClick={() => {
                      onChange({ ...data, contactId: c.id });
                      setContactOpen(false);
                    }}
                  >
                    {c.data.name}
                    <small>{c.data.role}</small>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {homeTask && (
          <PickerRow label="Ответственный" icon="contact">
            <strong className="pico-picker-value">{homeTask.assigneeName}</strong>
          </PickerRow>
        )}
      </div>
      {!homeTask && typePicker}
    </>
  );
}
export function TaskComposer({
  companies,
  projects,
  initial,
  homeTask,
  onSave,
}: {
  companies: Company[];
  projects: CrmRecord[];
  initial?: CrmRecord;
  homeTask?: HomeTaskDraft;
  onSave: (data: any, companyId: string, projectId: string | null) => Promise<void>;
}) {
  const [data, setData] = useState<TaskData>(() =>
      initial
        ? recordSchemas.task.parse(initial.data)
        : {
            text: '',
            due: today(),
            time: null,
            type: homeTask?.initialType || 'meeting',
            done: false,
            contactId: null,
          },
    ),
    [companyId, setCompanyId] = useState(initial?.companyId || ''),
    [projectId, setProjectId] = useState(initial?.projectId || ''),
    [clientOpen, setClientOpen] = useState(false),
    [contacts, setContacts] = useState<CrmRecord[]>([]),
    [error, setError] = useState(''),
    [contactError, setContactError] = useState(''),
    [busy, setBusy] = useState(false);
  const isHomeTask = !!homeTask;
  // Remember the last field until the keyboard retracts so a blur cannot move the close button mid-tap.
  const [editingDescription, setEditingDescription] = useState(false);
  useEffect(() => {
    let current = true;
    setContacts([]);
    setContactError('');
    if (companyId && !isHomeTask)
      api<{ records: CrmRecord[] }>(`/companies/${companyId}`)
        .then((d) => {
          if (current) setContacts(d.records.filter((r) => r.kind === 'contact'));
        })
        .catch((e) => {
          if (current) setContactError(e.message);
        });
    return () => {
      current = false;
    };
  }, [companyId, isHomeTask]);
  const clientRow = (
    <>
      <PickerRow
        label="Клиент"
        icon="clients"
        value={companyDisplayName(companies.find((c) => c.id === companyId)?.name)}
        onClick={() => setClientOpen(!clientOpen)}
      />
      {clientOpen && (
        <ClientPicker
          companies={companies}
          value={companyId}
          onChange={(id) => {
            setCompanyId(id);
            setProjectId('');
            setData((current) => ({ ...current, contactId: null }));
            setClientOpen(false);
          }}
        />
      )}
    </>
  );
  const details = (
    <>
      <TaskFields
        data={data}
        onChange={setData}
        contacts={contacts}
        projects={projects.filter((p) => p.companyId === companyId)}
        projectId={projectId}
        onProjectChange={setProjectId}
        clientRow={clientRow}
        homeTask={homeTask}
      />
      {contactError && (
        <p role="alert" className="error">
          Контакты не загружены: {contactError}
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy || (!!homeTask && !data.text.trim())}>
        {busy ? 'Сохраняем…' : homeTask ? 'Создать задачу' : 'Добавить задачу'}
      </button>
    </>
  );
  return (
    <form
      className="pico-compact-form pico-task-composer"
      data-editing-description={editingDescription || undefined}
      onFocus={
        isHomeTask
          ? (e) => setEditingDescription(e.target.matches('.pico-task-textarea'))
          : undefined
      }
      onSubmit={async (e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (busy || !data.text.trim()) return;
        if (!companyId) {
          setError('Выберите клиента');
          setClientOpen(true);
          return;
        }
        setBusy(true);
        setError('');
        try {
          await onSave(recordSchemas.task.parse(data), companyId, projectId || null);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <TaskDescription data={data} onChange={setData} homeTask={homeTask} />
      {isHomeTask ? (
        <div className="pico-task-details">
          <div>{details}</div>
        </div>
      ) : (
        details
      )}
    </form>
  );
}
const participantRoles = [
  'Заказчик',
  'Проектный институт',
  'Генподрядчик',
  'Подрядчик',
  'Интегратор',
  'Коммерческая организация',
];
type EquipmentItem = { division: string; name: string; amount: number | null };
function EquipmentEditor({
  initial,
  onSave,
  onClose,
}: {
  initial: EquipmentItem[];
  onSave: (items: EquipmentItem[]) => void;
  onClose: () => void;
}) {
  const initialKeys = [...new Set(initial.map((e) => e.division))];
  const groups = Object.fromEntries(
    initialKeys.map((key) => [key, initial.filter((e) => e.division === key)]),
  );
  const [selected, setSelected] = useState<string[]>(initialKeys),
    [amounts, setAmounts] = useState<Record<string, string>>(
      Object.fromEntries(
        initialKeys.map((key) => [
          key,
          groups[key]!.every((e) => e.amount !== null)
            ? millionValue(groups[key]!.reduce((sum, e) => sum + (e.amount || 0), 0))
            : '',
        ]),
      ),
    ),
    [error, setError] = useState('');
  const choices = [
    ...primaryDivisions,
    ...projectSupplyTypes,
    ...projectServiceTypes,
    ...initial.filter((e) => e.division === 'drives').map((e) => e.division),
  ];
  return (
    <Modal className="pico-project-options" title="Оборудование" onClose={onClose}>
      <div className="pico-compact-form">
        <Chips
          label="Направление"
          options={choices.filter((k) => primaryDivisions.includes(k as any) || k === 'drives')}
          multiple
          value={selected}
          onChange={setSelected}
        />
        <Chips
          label="Проектная поставка"
          options={projectSupplyTypes}
          multiple
          value={selected}
          onChange={setSelected}
        />
        <Chips
          label="Услуги"
          options={projectServiceTypes}
          multiple
          value={selected}
          onChange={setSelected}
        />
        <div className="section-head">
          <h3>Сумма по выбранному</h3>
          <small>млн ₽</small>
        </div>
        {selected.map((key) => (
          <div className="pico-amount-row" key={key}>
            <label htmlFor={'amount-' + key}>{divisionLabels[key] || labels[key] || key}</label>
            <input
              id={'amount-' + key}
              aria-label={'Сумма ' + (divisionLabels[key] || labels[key] || key) + ', млн ₽'}
              type="number"
              min="0"
              max="1000000"
              step="any"
              value={amounts[key] || ''}
              placeholder="Неизвестна"
              disabled={(groups[key]?.length || 0) > 1}
              onChange={(e) => setAmounts({ ...amounts, [key]: e.target.value })}
            />
          </div>
        ))}
        <p className="muted">
          У каждого направления своя сумма. Пустое поле означает, что сумма неизвестна. Несколько
          сохранённых позиций одного направления сохраняются раздельно.
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button
          type="button"
          className="primary"
          disabled={!selected.length}
          onClick={() => {
            const invalid = selected.some(
              (k) =>
                amounts[k] &&
                (!Number.isFinite(Number(amounts[k])) ||
                  Number(amounts[k]) < 0 ||
                  Number(amounts[k]) > 1000000),
            );
            if (invalid) {
              setError('Укажите корректные суммы');
              return;
            }
            onSave(
              selected.flatMap((key) =>
                groups[key] && groups[key]!.length > 1
                  ? groups[key]!
                  : [
                      {
                        division: key,
                        name:
                          initial.find((e) => e.division === key)?.name ||
                          divisionLabels[key] ||
                          labels[key] ||
                          key,
                        amount: fromMillions(amounts[key] || ''),
                      },
                    ],
              ),
            );
            onClose();
          }}
        >
          Добавить в проект
        </button>
      </div>
    </Modal>
  );
}
export function RecordForm({
  kind,
  initial,
  projects,
  onSave,
  companies = [],
  contacts = [],
  clientRow,
}: {
  clientRow?: ReactNode;
  companies?: Company[];
  contacts?: CrmRecord[];
  kind: Exclude<RecordKind, 'file'>;
  initial?: CrmRecord;
  projects: CrmRecord[];
  onSave: (data: any, projectId: string | null) => Promise<void>;
}) {
  const clean = { ...initial?.data };
  delete clean.completedAt;
  delete clean.reportId;
  const defaults = {
    contact: { name: '', role: '', phone: '', email: '' },
    project: { name: '', amount: null, due: null, stage: 'new', notes: '' },
    task: { text: '', due: today(), time: null, type: 'meeting', done: false, contactId: null },
    activity: { text: '', occurredOn: today() },
  };
  const [data, setData] = useState<any>(() =>
      initial
        ? recordSchemas[kind].parse(clean)
        : {
            ...recordSchemas[kind].parse({
              ...defaults[kind],
              ...(kind === 'task' || kind === 'activity' ? { text: 'Запись' } : { name: 'Запись' }),
            }),
            ...defaults[kind],
          },
    ),
    [projectId, setProjectId] = useState(initial?.projectId || ''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [equipmentOpen, setEquipmentOpen] = useState(false),
    [participantOpen, setParticipantOpen] = useState(false),
    [participantIndex, setParticipantIndex] = useState<number | null>(null),
    [participant, setParticipant] = useState<any>({
      companyId: '',
      role: 'Заказчик',
      contactId: null,
      currentTask: '',
      nextStep: '',
    }),
    [participantContacts, setParticipantContacts] = useState<CrmRecord[]>([]),
    [linkError, setLinkError] = useState(''),
    [linksLoading, setLinksLoading] = useState(false),
    [removeIndex, setRemoveIndex] = useState<number | null>(null),
    [dragIndex, setDragIndex] = useState<number | null>(null),
    [participantClientOpen, setParticipantClientOpen] = useState(true);
  useEffect(() => {
    let current = true;
    setParticipantContacts([]);
    setLinkError('');
    if (participantOpen && participant.companyId) {
      setLinksLoading(true);
      api<{ records: CrmRecord[] }>(`/companies/${participant.companyId}`)
        .then((detail) => {
          if (current) setParticipantContacts(detail.records.filter((r) => r.kind === 'contact'));
        })
        .catch((e) => {
          if (current) setLinkError(e.message);
        })
        .finally(() => {
          if (current) setLinksLoading(false);
        });
    } else setLinksLoading(false);
    return () => {
      current = false;
    };
  }, [participantOpen, participant.companyId]);
  function change(key: string, value: any) {
    setData((current: any) => ({ ...current, [key]: value }));
  }
  function reorder(from: number, to: number) {
    if (from === to || to < 0 || to >= data.participants.length) return;
    const next = [...data.participants],
      item = next.splice(from, 1)[0];
    next.splice(to, 0, item);
    change('participants', next);
  }
  function openParticipant(index: number | null) {
    setParticipantIndex(index);
    setParticipant(
      index === null
        ? { companyId: '', role: 'Заказчик', contactId: null, currentTask: '', nextStep: '' }
        : { ...data.participants[index] },
    );
    setParticipantClientOpen(index === null);
    setParticipantOpen(true);
  }
  const total =
    kind === 'project' &&
    data.equipment.length &&
    data.equipment.every((e: EquipmentItem) => e.amount !== null)
      ? data.equipment.reduce((s: number, e: EquipmentItem) => s + (e.amount || 0), 0)
      : null;
  return (
    <form
      className={'pico-compact-form pico-record-form form-' + kind}
      onSubmit={async (e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
          await onSave(recordSchemas[kind].parse(data), projectId || null);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {kind === 'contact' && (
        <>
          {[
            ['name', 'Имя'],
            ['role', 'Должность'],
            ['phone', 'Телефон'],
            ['email', 'Email'],
          ].map(([key, label]) => (
            <Field key={key} label={label}>
              {key === 'name' || key === 'role' ? (
                <GrowingTextarea
                  singleLine
                  aria-label={label}
                  required={key === 'name'}
                  value={data[key]}
                  placeholder={key === 'name' ? 'Например, Иванов Сергей' : undefined}
                  onChange={(e) => change(key, e.target.value)}
                />
              ) : (
                <input
                  required={key === 'name'}
                  type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'}
                  value={data[key]}
                  placeholder={
                    key === 'name'
                      ? 'Например, Иванов Сергей'
                      : key === 'phone'
                        ? '+7 900 000-00-00'
                        : undefined
                  }
                  onChange={(e) => change(key, e.target.value)}
                />
              )}
            </Field>
          ))}
          <p className="muted">
            <Icon name="sparkles" size={13} /> Pico выстроит контакты по иерархии компании
          </p>
        </>
      )}
      {kind === 'task' && (
        <>
          <TaskDescription data={data} onChange={setData} />
          <TaskFields
            data={data}
            onChange={setData}
            contacts={contacts}
            projects={projects}
            projectId={projectId}
            onProjectChange={setProjectId}
          />
        </>
      )}
      {kind === 'activity' && (
        <>
          <Field label="Результат общения">
            <GrowingTextarea
              aria-label="Результат общения"
              required
              rows={4}
              value={data.text}
              onChange={(e) => change('text', e.target.value)}
            />
          </Field>
          <Field label="Дата общения">
            <input
              required
              type="date"
              value={data.occurredOn}
              onChange={(e) => change('occurredOn', e.target.value)}
            />
          </Field>
        </>
      )}
      {kind === 'project' && (
        <>
          <Field label="Название проекта">
            <GrowingTextarea
              singleLine
              aria-label="Название проекта"
              required
              value={data.name}
              placeholder="Например, ТЭЦ-3 — модернизация"
              onChange={(e) => change('name', e.target.value)}
            />
          </Field>
          {clientRow}
          <div className="pico-form-two">
            <Field label="Город проекта">
              <input
                aria-label="Город"
                value={data.city}
                placeholder="Калининград"
                onChange={(e) => change('city', e.target.value)}
              />
            </Field>
            <Field label="Тип объекта">
              <input
                value={data.objectType}
                placeholder="ТЭЦ, подстанция…"
                onChange={(e) => change('objectType', e.target.value)}
              />
            </Field>
          </div>
          <section className="pico-form-section">
            <div className="section-head">
              <h3>Оборудование</h3>
              <strong>Итого: {total === null ? 'Неизвестно' : money(total)}</strong>
            </div>
            {data.equipment.map((e: EquipmentItem, index: number) => (
              <div className="pico-equipment-entry" key={index}>
                <span>{e.name}</span>
                <strong>{money(e.amount)}</strong>
                <button
                  type="button"
                  aria-label={'Убрать оборудование ' + e.name}
                  onClick={() => {
                    const next = data.equipment.filter((_: any, i: number) => i !== index);
                    setData({
                      ...data,
                      equipment: next,
                      amount:
                        next.length && next.every((e: EquipmentItem) => e.amount !== null)
                          ? next.reduce((s: number, e: EquipmentItem) => s + (e.amount || 0), 0)
                          : null,
                    });
                  }}
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="pico-add-row pico-dashed"
              onClick={() => setEquipmentOpen(true)}
            >
              <Icon name="plus" size={14} /> Добавить оборудование
            </button>
          </section>
          <div className="pico-form-two">
            <Field label="Дата закупки">
              <input
                type="date"
                value={data.purchaseDate || ''}
                onChange={(e) => change('purchaseDate', e.target.value || null)}
              />
            </Field>
            <Field label="Срок">
              <input
                type="date"
                value={data.due || ''}
                onChange={(e) => change('due', e.target.value || null)}
              />
            </Field>
          </div>
          <section className="pico-form-section">
            <div className="section-head">
              <h3>Участники</h3>
              <small>Измените порядок участников</small>
            </div>
            {data.participants.map((item: any, index: number) => (
              <div
                className="pico-participant-entry"
                key={item.companyId + '-' + index}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null) reorder(dragIndex, index);
                  setDragIndex(null);
                }}
              >
                <button
                  type="button"
                  className="pico-entry-main"
                  onClick={() => openParticipant(index)}
                >
                  <Icon name="clients" size={16} />
                  <span>
                    <strong>
                      {companyDisplayName(companies.find((c) => c.id === item.companyId)?.name) ||
                        'Клиент недоступен'}
                    </strong>
                    <small>{item.role}</small>
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Переместить участника выше"
                  disabled={index === 0}
                  onClick={() => reorder(index, index - 1)}
                >
                  <Icon name="chevron-up" size={13} />
                </button>
                <button
                  type="button"
                  aria-label="Переместить участника ниже"
                  disabled={index === data.participants.length - 1}
                  onClick={() => reorder(index, index + 1)}
                >
                  <Icon name="chevron-down" size={13} />
                </button>
                <button
                  type="button"
                  aria-label="Убрать участника"
                  onClick={() => setRemoveIndex(index)}
                >
                  <Icon name="close" size={14} />
                </button>
                <span className="pico-drag-handle" aria-hidden="true">
                  ⠿
                </span>
              </div>
            ))}
            <button
              type="button"
              className="pico-add-row pico-dashed"
              onClick={() => openParticipant(null)}
            >
              <Icon name="plus" size={14} /> Добавить участника
            </button>
          </section>
          <details className="pico-advanced">
            <summary>Дополнительные поля</summary>
            <Field label="Стадия">
              <Select value={data.stage} onChange={(v) => change('stage', v)} options={stages} />
            </Field>
            <Field label="Сумма, ₽">
              <input
                type="number"
                min="0"
                step="any"
                value={data.amount ?? ''}
                onChange={(e) =>
                  change('amount', e.target.value === '' ? null : Number(e.target.value))
                }
              />
            </Field>
            <Field label="Описание">
              <GrowingTextarea
                aria-label="Описание"
                rows={2}
                value={data.notes}
                onChange={(e) => change('notes', e.target.value)}
              />
            </Field>
          </details>
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy
          ? 'Сохраняем…'
          : kind === 'project'
            ? 'Сохранить проект'
            : kind === 'task'
              ? 'Добавить задачу'
              : kind === 'contact'
                ? 'Сохранить контакт'
                : 'Сохранить'}
      </button>
      {kind === 'project' && equipmentOpen && (
        <EquipmentEditor
          initial={data.equipment}
          onClose={() => setEquipmentOpen(false)}
          onSave={(items) =>
            setData({
              ...data,
              equipment: items,
              amount:
                items.length && items.every((e) => e.amount !== null)
                  ? items.reduce((s, e) => s + (e.amount || 0), 0)
                  : null,
            })
          }
        />
      )}
      {kind === 'project' && participantOpen && (
        <Modal
          className="pico-project-options"
          title={participantIndex === null ? 'Новый участник' : 'Редактировать участника'}
          onClose={() => setParticipantOpen(false)}
        >
          <div className="pico-compact-form">
            {participantClientOpen ? (
              <ClientPicker
                companies={companies}
                value={participant.companyId}
                exclude={data.participants
                  .filter((_: any, i: number) => i !== participantIndex)
                  .map((p: any) => p.companyId)}
                onChange={(companyId) => {
                  setParticipant({ ...participant, companyId, contactId: null });
                  setParticipantClientOpen(false);
                }}
              />
            ) : (
              <PickerRow
                label="Клиент"
                icon="clients"
                value={
                  companyDisplayName(companies.find((c) => c.id === participant.companyId)?.name) ||
                  'Клиент недоступен'
                }
                onClick={() => setParticipantClientOpen(true)}
              />
            )}
            <Chips
              label="Роль в проекте"
              options={
                participantRoles.includes(participant.role)
                  ? participantRoles
                  : [...participantRoles, participant.role]
              }
              value={participant.role}
              onChange={(role) => setParticipant({ ...participant, role })}
            />
            <Field label="Контакт участника">
              <select
                value={participant.contactId || ''}
                disabled={linksLoading || !!linkError}
                onChange={(e) =>
                  setParticipant({ ...participant, contactId: e.target.value || null })
                }
              >
                <option value="">Не выбран</option>
                {participantContacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.data.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Текущая задача">
              <input
                value={participant.currentTask}
                onChange={(e) => setParticipant({ ...participant, currentTask: e.target.value })}
              />
            </Field>
            <Field label="Следующий шаг">
              <input
                value={participant.nextStep}
                onChange={(e) => setParticipant({ ...participant, nextStep: e.target.value })}
              />
            </Field>
            {linksLoading && <p role="status">Загрузка контактов…</p>}
            {linkError && (
              <p role="alert" className="error">
                Контакты недоступны: {linkError}
              </p>
            )}
            <button
              type="button"
              className="primary"
              disabled={!participant.companyId || linksLoading || !!linkError}
              onClick={() => {
                const next = [...data.participants],
                  value = { ...participant, contactId: participant.contactId || null };
                if (participantIndex === null) next.push(value);
                else next[participantIndex] = value;
                change('participants', next);
                setParticipantOpen(false);
              }}
            >
              {participantIndex === null ? 'Добавить участника' : 'Сохранить участника'}
            </button>
          </div>
        </Modal>
      )}
      {removeIndex !== null && (
        <Modal title="Удалить участника?" onClose={() => setRemoveIndex(null)}>
          <p>Удалить участника из этого проекта?</p>
          <div className="actions">
            <button type="button" onClick={() => setRemoveIndex(null)}>
              Отмена
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                change(
                  'participants',
                  data.participants.filter((_: any, i: number) => i !== removeIndex),
                );
                setRemoveIndex(null);
              }}
            >
              Подтвердить удаление
            </button>
          </div>
        </Modal>
      )}
    </form>
  );
}
