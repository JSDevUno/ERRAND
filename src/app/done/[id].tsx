import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { formatMinute } from '@/engine';
import { useItemName, useText, useTrip } from '@/state/hooks';
import { newId, nowMinute, todayDate, useApp } from '@/state/store';
import { keptItems, repeatTrip } from '@/trip/trip';
import {
  Body,
  Button,
  Card,
  Missing,
  Notice,
  Row,
  Screen,
  Sign,
  styles as shared,
  TicketEdge,
  useConfirm,
} from '@/ui/components';
import { longDay, peso } from '@/ui/format';
import { color } from '@/ui/theme';

export default function Done() {
  const text = useText();
  const words = text.doneScreen;
  const itemName = useItemName();
  const open = useTrip();
  const saveTrip = useApp((state) => state.saveTrip);
  const deleteTrip = useApp((state) => state.deleteTrip);
  const confirm = useConfirm(text.build.deleteAsk, text.build.delete, () => {
    if (open) deleteTrip(open.trip);
    router.dismissTo('/');
  });
  if (!open?.trip.progress) return <Missing />;

  const { trip } = open;
  const { done, spent } = open.trip.progress;
  const kept = keptItems(trip, open.context.rules);
  const repeat = () => {
    const again = repeatTrip(trip, todayDate(), nowMinute(), newId);
    saveTrip(again);
    router.replace(`/build/${again.id}`);
  };

  return (
    <Screen
      title={words.title}
      tint={color.green}
      footer={
        <Row>
          <Button label={words.again} onPress={repeat} />
          <Button
            label={text.common.goHome}
            onPress={() => router.dismissTo('/')}
            tint={color.ink}
            labelTint={color.white}
            grow={1.4}
          />
        </Row>
      }
    >
      <View>
        <TicketEdge behind={color.green} isTop />
        <View style={styles.ticket}>
          <Body size={15}>{longDay(trip.date, todayDate(), text)}</Body>
          <Sign size={34} numberOfLines={1} adjustsFontSizeToFit>
            {trip.name}
          </Sign>
          <Row>
            <View style={shared.fill}>
              <Body size={15}>{words.spent}</Body>
              <Sign size={26}>{peso(spent)}</Sign>
            </View>
            <View style={shared.fill}>
              <Body size={15}>{text.share.stops(done.length)}</Body>
              <Sign size={26}>{formatMinute(open.trip.progress.clock)}</Sign>
            </View>
          </Row>
        </View>
        <TicketEdge behind={color.green} />
      </View>
      {done.length > 0 ? <Body>{words.real}</Body> : null}
      {done.map(({ stopId, arrivedAt, doneAt }) => (
        <Card key={stopId} style={styles.stop}>
          <Sign size={18} style={shared.fill}>
            {open.stop(stopId).name}
          </Sign>
          <Body>{text.minutes(Math.max(0, doneAt - arrivedAt))}</Body>
        </Card>
      ))}
      {done.length > 0 ? <Body size={16}>{words.learned}</Body> : null}
      {kept.length > 0 ? <Notice>{words.kept(kept.map(itemName).join(', '))}</Notice> : null}
      <Row>
        <Button label={text.build.delete} onPress={confirm.ask} size={14} />
      </Row>
      {confirm.dialog}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ticket: { gap: 6, padding: 14, backgroundColor: color.pink },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
