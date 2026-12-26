import nodemailer from "nodemailer";
import { env } from "../config/env";
import { logger } from "./logger";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

type Transport = (mail: Mail) => Promise<unknown>;

function defaultTransport(): Transport {
  if (env.SMTP_URL) {
    const smtp = nodemailer.createTransport(env.SMTP_URL);
    return (mail) => smtp.sendMail({ from: env.MAIL_FROM, ...mail });
  }
  return async (mail) => {
    // Only for local development: these messages contain live reset links.
    if (env.NODE_ENV === "development") {
      logger.info(`Email not sent (SMTP_URL unset)\nTo: ${mail.to}\n${mail.text}`);
    }
  };
}

let transport = defaultTransport();

/** For tests. */
export function setMailTransport(next: Transport) {
  transport = next;
}

/** Fire and forget, so response times do not depend on whether a message was sent. */
export function sendMail(mail: Mail) {
  void transport(mail).catch((error: unknown) => {
    logger.error({ err: error }, "Failed to send email");
  });
}
