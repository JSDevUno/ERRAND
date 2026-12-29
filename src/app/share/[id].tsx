import { useState } from 'react';
import { Modal, Pressable, Share as NativeShare, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

import { toLink } from '@/services/share';
import { useText, useTrip } from '@/state/hooks';
import { useApp } from '@/state/store';
import {
  Body,
  Button,
  Check,
  Missing,
  Notice,
  Row,
  Screen,
  Sign,
  TicketEdge,
} from '@/ui/components';
import { color } from '@/ui/theme';

/** Longest text a phone camera still reads reliably from a screen. */
const MAX_QR = 2300;

export default function ShareScreen() {
  const text = useText();
  const words = text.share;
  const open = useTrip();
  const items = useApp((state) => state.items);
  const [includesCosts, setCosts] = useState(true);
  const [includesStart, setStart] = useState(false);
  const [includesRide, setRide] = useState(true);
  const [isQrOpen, setQrOpen] = useState(false);
  const [isTooLong, setTooLong] = useState(false);
  if (!open || open.trip.stops.length === 0) return <Missing />;

  const { trip } = open;
  const link = toLink(trip, { includesCosts, includesStart, includesRide }, items);
  const names = trip.stops.map((stop) => stop.name).join(', ');

  return (
    <Screen
      title={words.title}
      tint={color.red}
      isDark
      footer={
        <Row>
          <Button
            label={words.qr}
            onPress={() => (link.length > MAX_QR ? setTooLong(true) : setQrOpen(true))}
          />
          <Button
            label={words.send}
            tint={color.yellow}
            grow={1.8}
            onPress={() =>
              void NativeShare.share({ message: words.message(trip.name, names, link) }).catch(
                () => undefined,
              )
            }
          />
        </Row>
      }
    >
      <View style={styles.tilt}>
        <TicketEdge behind={color.red} isTop />
        <View style={styles.ticket}>
          <Body size={15}>{words.copyable}</Body>
          <Sign size={34} numberOfLines={1} adjustsFontSizeToFit>
            {trip.name}
          </Sign>
          <Body>{names}</Body>
          <Body size={15}>
            {`${words.stops(trip.stops.length)}. ${includesStart && trip.start ? words.from(trip.start.name) : words.hidden}`}
          </Body>
        </View>
        <TicketEdge behind={color.red} />
      </View>
      <Body tint={color.white}>{words.what}</Body>
      <Check
        title={words.costs}
        note={words.costsNote}
        isOn={includesCosts}
        onPress={() => setCosts(!includesCosts)}
      />
      <Check
        title={words.start}
        note={words.startNote}
        isOn={includesStart}
        onPress={() => setStart(!includesStart)}
      />
      <Check
        title={words.ride}
        note={words.rideNote}
        isOn={includesRide}
        onPress={() => setRide(!includesRide)}
      />
      {isTooLong ? <Notice>{words.tooLong}</Notice> : null}
      <Body tint={color.white}>{words.note}</Body>
      <Modal
        visible={isQrOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQrOpen(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={text.common.back}
          onPress={() => setQrOpen(false)}
          style={styles.shade}
        >
          <View style={styles.code}>
            <QRCode value={link} size={290} ecl="L" color={color.ink} />
          </View>
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tilt: { marginHorizontal: 8, marginVertical: 8, transform: [{ rotate: '-1.5deg' }] },
  ticket: { gap: 4, padding: 14, backgroundColor: color.pink },
  shade: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(23,21,92,0.8)',
  },
  code: { padding: 18, backgroundColor: color.white },
});
