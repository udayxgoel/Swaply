export type TransactionalEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

export interface EmailProvider {
  send(message: TransactionalEmail): Promise<{ providerId: string }>;
}

export class ConsoleEmailProvider implements EmailProvider {
  async send(message: TransactionalEmail) {
    console.info("Queued Swaply email", {
      to: message.to,
      subject: message.subject,
    });

    return { providerId: `console:${Date.now()}` };
  }
}

