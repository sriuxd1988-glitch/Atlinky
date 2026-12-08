import { Injectable, Logger } from "@nestjs/common";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

// Phase 2 provider: "console" prints the email to the API log, which is enough for local
// development and testing. A real SMTP or Resend provider is added before launch.
@Injectable()
export class MailService {
  private readonly logger = new Logger("Mail");

  async send(message: MailMessage): Promise<void> {
    const provider = process.env.EMAIL_PROVIDER || "console";
    if (provider !== "console") {
      throw new Error(`EMAIL_PROVIDER "${provider}" is not implemented yet. Use "console".`);
    }
    this.logger.log(
      `\n----- EMAIL (console provider) -----\nTo: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n------------------------------------`,
    );
  }
}
