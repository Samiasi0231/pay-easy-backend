// ============================================
// src/mail/brevo-mail.service.ts
// ============================================
import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';

@Injectable()
export class BrevoMailService {
  private readonly logger = new Logger(BrevoMailService.name);
  private readonly apiUrl = 'https://api.brevo.com/v3/smtp/email';
  private readonly apiKey = process.env.BREVO_API_KEY;

  async sendOtpEmail(to: string, name: string, otp: string): Promise<void> {
    try {
      await axios.post(
        this.apiUrl,
        {
          sender: {
            name: process.env.MAIL_FROM_NAME || 'PayEasy',
            email: process.env.MAIL_FROM_EMAIL || 'noreply@payeasy.com',
          },
          to: [{ email: to, name }],
          subject: `${otp} is your PayEasy verification code`,
          htmlContent: `
            <!DOCTYPE html>
            <html>
              <body style="margin:0;padding:0;background:#0A0F1E;font-family:'DM Sans',Arial,sans-serif;">
                <table width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td align="center" style="padding:40px 20px;">
                      <table width="480" cellpadding="0" cellspacing="0"
                        style="background:#111827;border-radius:16px;overflow:hidden;border:1px solid rgba(255,255,255,0.08);">

                        <!-- Header -->
                        <tr>
                          <td align="center" style="padding:32px 40px 24px;">
                            <div style="width:48px;height:48px;background:#00E676;border-radius:12px;
                              display:inline-flex;align-items:center;justify-content:center;
                              font-size:22px;font-weight:900;color:#0A0F1E;line-height:48px;">
                              P
                            </div>
                            <h1 style="margin:16px 0 0;color:#ffffff;font-size:22px;font-weight:700;">
                              Verify your email
                            </h1>
                          </td>
                        </tr>

                        <!-- Body -->
                        <tr>
                          <td style="padding:0 40px 32px;">
                            <p style="margin:0 0 24px;color:rgba(255,255,255,0.6);font-size:15px;line-height:1.6;">
                              Hi ${name.split(' ')[0]}, here is your one-time verification code:
                            </p>

                            <!-- OTP Box -->
                            <div style="background:#0A0F1E;border:1px solid rgba(0,230,118,0.3);
                              border-radius:12px;padding:24px;text-align:center;margin-bottom:24px;">
                              <span style="font-size:40px;font-weight:900;color:#00E676;
                                letter-spacing:12px;">${otp}</span>
                            </div>

                            <p style="margin:0 0 8px;color:rgba(255,255,255,0.4);font-size:13px;text-align:center;">
                              This code expires in <strong style="color:rgba(255,255,255,0.6);">10 minutes</strong>
                            </p>
                            <p style="margin:0;color:rgba(255,255,255,0.3);font-size:12px;text-align:center;">
                              If you didn't create a PayEasy account, ignore this email.
                            </p>
                          </td>
                        </tr>

                        <!-- Footer -->
                        <tr>
                          <td style="padding:20px 40px;border-top:1px solid rgba(255,255,255,0.06);">
                            <p style="margin:0;color:rgba(255,255,255,0.2);font-size:12px;text-align:center;">
                              © ${new Date().getFullYear()} PayEasy · Secure digital payments
                            </p>
                          </td>
                        </tr>

                      </table>
                    </td>
                  </tr>
                </table>
              </body>
            </html>
          `,
        },
        {
          headers: {
            'api-key': this.apiKey,
            'Content-Type': 'application/json',
          },
        },
      );

      this.logger.log(`✅ OTP email sent to ${to}`);
    } catch (error) {
      this.logger.error(
        `❌ Failed to send OTP email to ${to}:`,
        error?.response?.data || error.message,
      );
      throw new Error('Failed to send verification email. Please try again.');
    }
  }
}
