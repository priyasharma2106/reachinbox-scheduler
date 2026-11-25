import nodemailer from 'nodemailer';

let transporter: nodemailer.Transporter | null = null;

async function getMailer() {
  if (transporter) return transporter;

  const account = await nodemailer.createTestAccount();

  console.log('Ethereal account created:', account.user);

  transporter = nodemailer.createTransport({
    host: 'smtp.ethereal.email',
    port: 587,
    secure: false,
    auth: {
      user: account.user,
      pass: account.pass,
    },
  });

  return transporter;
}

export async function sendEmail(
  recipient: string,
  subject: string,
  body: string
) {
  const mailer = await getMailer();

  const info = await mailer.sendMail({
    from: '"ReachInbox Demo" <demo@reachinbox.test>',
    to: recipient,
    subject,
    text: body,
  });

  console.log('Email sent:', recipient);
  console.log('Message ID:', info.messageId);
  console.log('Accepted:', info.accepted);
  console.log('Rejected:', info.rejected);

  const previewUrl = nodemailer.getTestMessageUrl(info);

  if (previewUrl) {
    console.log('ETHEREAL PREVIEW URL:', previewUrl);
  } else {
    console.log('Preview URL unavailable for this message.');
  }

  return info;
}