import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

@Injectable()
export class EmailSenderService {
  private readonly host: string | undefined;
  private readonly from: string;
  private readonly transporter: Transporter | null;

  constructor(config: ConfigService) {
    this.host = config.get<string>('SMTP_HOST');
    this.from = config.get<string>('MAIL_FROM') ?? 'Trámites <no-reply@localhost>';
    if (!this.host) {
      this.transporter = null;
      return;
    }

    const port = Number(config.get<string>('SMTP_PORT') ?? 587);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('SMTP_PORT debe ser un puerto válido.');
    }

    this.transporter = nodemailer.createTransport({
      host: this.host,
      port,
      secure: config.get<string>('SMTP_SECURE') === 'true',
      auth: config.get<string>('SMTP_USER')
        ? {
            user: config.get<string>('SMTP_USER'),
            pass: config.get<string>('SMTP_PASSWORD'),
          }
        : undefined,
    });
  }

  isConfigured(): boolean {
    return this.transporter !== null;
  }

  async send(to: string, subject: string, text: string): Promise<void> {
    if (!this.transporter) throw new Error('SMTP no está configurado.');
    await this.transporter.sendMail({ from: this.from, to, subject, text });
  }
}