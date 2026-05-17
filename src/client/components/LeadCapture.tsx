import { FormEvent, useState } from 'react';

interface LeadCaptureProps {
  buyerBrief: string;
  chatSessionId: string | null;
  listingIds: string[];
  disabled: boolean;
}

export function LeadCapture({ buyerBrief, chatSessionId, listingIds, disabled }: LeadCaptureProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredViewingTime, setPreferredViewingTime] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || isSubmitting) return;
    if (!chatSessionId || listingIds.length === 0) return;

    const nextFieldErrors = validateLeadFields({
      name,
      email,
      phone,
      preferredViewingTime,
    });
    setFieldErrors(nextFieldErrors);
    setNotice(null);
    setError(null);
    if (Object.keys(nextFieldErrors).length > 0) return;

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone,
          preferredViewingTime,
          listingIds,
          buyerBrief,
          chatSessionId,
        }),
      });
      const body = await readJson(response);
      if (!response.ok) throw new Error(body.error ?? 'Unable to capture interest');

      setNotice(body.notice ?? 'Captured in local demo storage only.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to capture interest');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="lead-panel" aria-labelledby="lead-title">
      <div className="panel-heading compact-heading">
        <p className="eyebrow">Viewing interest</p>
        <h2 id="lead-title">Lead capture</h2>
      </div>
      <p className="demo-caveat">Local demo capture only. No viewing request is sent.</p>

      <form className="lead-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="lead-name">Name</label>
        <input
          aria-describedby={fieldErrors.name ? 'lead-name-error' : undefined}
          aria-invalid={Boolean(fieldErrors.name)}
          id="lead-name"
          required
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        {fieldErrors.name ? (
          <p className="field-error" id="lead-name-error">
            {fieldErrors.name}
          </p>
        ) : null}

        <label htmlFor="lead-email">Email</label>
        <input
          aria-describedby={fieldErrors.contact ? 'lead-contact-error' : undefined}
          aria-invalid={Boolean(fieldErrors.contact)}
          id="lead-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <label htmlFor="lead-phone">Phone</label>
        <input
          aria-describedby={fieldErrors.contact ? 'lead-contact-error' : undefined}
          aria-invalid={Boolean(fieldErrors.contact)}
          id="lead-phone"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
        {fieldErrors.contact ? (
          <p className="field-error" id="lead-contact-error">
            {fieldErrors.contact}
          </p>
        ) : null}

        <label htmlFor="preferred-viewing-time">Preferred viewing time</label>
        <input
          aria-describedby={
            fieldErrors.preferredViewingTime ? 'preferred-viewing-time-error' : undefined
          }
          aria-invalid={Boolean(fieldErrors.preferredViewingTime)}
          id="preferred-viewing-time"
          required
          value={preferredViewingTime}
          onChange={(event) => setPreferredViewingTime(event.target.value)}
        />
        {fieldErrors.preferredViewingTime ? (
          <p className="field-error" id="preferred-viewing-time-error">
            {fieldErrors.preferredViewingTime}
          </p>
        ) : null}

        {Object.keys(fieldErrors).length > 0 ? (
          <p className="form-alert" role="alert">
            Complete the highlighted fields before capturing interest.
          </p>
        ) : null}
        {notice ? (
          <p className="form-notice" role="status">
            {notice}
          </p>
        ) : null}
        {error ? (
          <p className="form-alert" role="alert">
            {error}
          </p>
        ) : null}

        <button type="submit" disabled={disabled || isSubmitting}>
          {isSubmitting ? 'Capturing...' : 'Capture interest'}
        </button>
      </form>
    </section>
  );
}

function validateLeadFields(input: {
  name: string;
  email: string;
  phone: string;
  preferredViewingTime: string;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.name.trim()) errors.name = 'Name is required.';
  if (!input.email.trim() && !input.phone.trim()) errors.contact = 'Email or phone is required.';
  if (!input.preferredViewingTime.trim()) {
    errors.preferredViewingTime = 'Preferred viewing time is required.';
  }

  return errors;
}

async function readJson(response: Response): Promise<Record<string, string>> {
  try {
    const body = await response.json();
    return isRecord(body) ? body : {};
  } catch {
    throw new Error('We could not read the lead response.');
  }
}

function isRecord(value: unknown): value is Record<string, string> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
