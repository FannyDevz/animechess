import { createTransport } from 'nodemailer';

/** SMTP_URL berbentuk smtps://pengguna:sandi@host:465. */
export function mailer(smtpUrl: string, from: string) {
  const transport = createTransport(smtpUrl);
  return async (email: string, code: string) => {
    await transport.sendMail({
      from,
      to: email,
      subject: `${code}: AniChess`,
      text: `Kode masuk AniChess: ${code}\n\nBerlaku 10 menit. Jangan berikan kode ini ke siapa pun.\nKalau Anda tidak memintanya, abaikan email ini.\n\n---\n\nYour AniChess sign-in code: ${code}\nIt expires in 10 minutes. Do not share it with anyone.`,
    });
  };
}
