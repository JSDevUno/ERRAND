import { ai } from '@/services/ai';
import { MODEL } from '@/services/ai.types';
import { useAiStatus, useText } from '@/state/hooks';
import { Body, Button, Card, Row, Sign } from './components';
import { color } from './theme';

/** Says what the AI needs before it can read a sentence. Nothing when it is ready. */
export function AiCard({ onLater }: { onLater?: () => void }) {
  const text = useText();
  const words = text.ai;
  const status = useAiStatus();
  if (status.state === 'ready') return null;

  const isOffered = status.state === 'missing' || status.state === 'failed';
  const note =
    status.state === 'unsupported'
      ? words.unsupported[status.reason]
      : status.state === 'failed'
        ? words.failed[status.reason]
        : status.state === 'downloading'
          ? words.progress(status.progress)
          : status.state === 'preparing'
            ? words.preparing(status.progress)
            : words.offer(MODEL.sizeLabel);
  return (
    <Card tint={color.sky}>
      <Sign size={19}>{words.title}</Sign>
      <Body size={16}>{note}</Body>
      {isOffered || status.state === 'downloading' ? (
        <Row style={{ marginTop: 8 }}>
          {isOffered ? (
            <Button
              label={words.get}
              size={15}
              tint={color.yellow}
              onPress={() => void ai.download()}
            />
          ) : (
            <Button label={words.stop} size={15} onPress={ai.pause} />
          )}
          {isOffered && onLater ? <Button label={words.later} size={15} onPress={onLater} /> : null}
        </Row>
      ) : null}
    </Card>
  );
}
