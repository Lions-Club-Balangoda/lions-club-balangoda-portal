/**
 * src/lib/email.ts
 * Transactional Email Helper (Resend HTTPS API) (LBW-60)
 *
 * - Uses dedicated server-only RESEND_API_KEY via HTTPS fetch (no extra npm packages).
 * - Supports injectable mock transport for automated tests.
 * - Never logs email bodies, reset tokens, or API keys.
 */

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailSendResult {
  sent: boolean;
  messageId?: string;
  error?: string;
}

export type EmailTransport = (message: EmailMessage) => Promise<EmailSendResult>;

let testTransport: EmailTransport | null = null;

/**
 * Injects a mock email transport for unit/integration tests.
 */
export function setEmailTransportForTests(transport: EmailTransport | null): void {
  testTransport = transport;
}

function isPlaceholderKey(value: string | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return !trimmed || /placeholder|example|changeme|your[_-]/i.test(trimmed);
}

/**
 * Sends a transactional email using the configured Resend HTTPS API.
 * Returns { sent: false, error } safely when email service is unconfigured or fails.
 */
export async function sendTransactionalEmail(message: EmailMessage): Promise<EmailSendResult> {
  if (testTransport) {
    return testTransport(message);
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (isPlaceholderKey(apiKey)) {
    return {
      sent: false,
      error: 'Email service is not configured (missing RESEND_API_KEY).',
    };
  }

  const from =
    process.env.EMAIL_FROM?.trim() || 'Lions Club of Balangoda <noreply@lionsbalangoda.org>';

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });

    if (!response.ok) {
      return {
        sent: false,
        error: `Email provider returned status ${response.status}.`,
      };
    }

    const data = (await response.json().catch(() => ({}))) as { id?: string };
    return {
      sent: true,
      messageId: data.id,
    };
  } catch {
    return {
      sent: false,
      error: 'Email provider network request failed.',
    };
  }
}
