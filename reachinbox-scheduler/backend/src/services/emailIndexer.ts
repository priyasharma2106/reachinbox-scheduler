import { elasticClient, EMAIL_INDEX } from '../config/elasticsearch';

export async function indexEmail(email: {
  id: string;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  scheduledAt: Date;
  senderId: string;
}) {
  try {
    await elasticClient.index({
      index: EMAIL_INDEX,
      id: email.id,
      document: {
        ...email,
        scheduledAt: email.scheduledAt.toISOString(),
        indexedAt: new Date().toISOString(),
      },
      refresh: 'wait_for',
    });

    console.log(`Email indexed in Elasticsearch: ${email.id}`);
  } catch (error) {
    console.error('Elasticsearch indexing error:', error);
  }
}