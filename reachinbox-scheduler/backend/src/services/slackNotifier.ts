
import axios from 'axios';

export async function sendSlackNotification(message: string) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;

  if (!webhookUrl) {
    console.warn('Slack webhook is not configured.');
    return;
  }

  try {
    await axios.post(webhookUrl, {
      text: `⚠️ ReachInbox Rate Limit Alert\n${message}`,
    });

    console.log('Slack notification sent successfully.');
  } catch (error: any) {
    console.error(
      'Slack notification failed:',
      error.response?.data || error.message
    );
  }
}
