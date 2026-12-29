import { StyleSheet, View } from 'react-native';

import { bundledRules } from '@/rules/rules';
import type { RideType } from '@/rules/schema';
import { useText } from '@/state/hooks';
import { useApp } from '@/state/store';
import {
  AmountField,
  Body,
  Button,
  Card,
  Notice,
  Row,
  Screen,
  Sign,
  styles as shared,
} from '@/ui/components';
import { color } from '@/ui/theme';

const RIDES: readonly RideType[] = ['commute', 'motor', 'car'];

/** Every number the app plans with: where it came from, and a way to change it. */
export default function Values() {
  const text = useText();
  const words = text.values;
  const rules = useApp((state) => state.rules);
  const check = useApp((state) => state.rulesCheck);
  const updateRules = useApp((state) => state.updateRules);
  const settings = useApp((state) => state.settings);
  const changeSettings = useApp((state) => state.changeSettings);
  const myKinds = useApp((state) => state.myKinds);
  const deleteMyKind = useApp((state) => state.deleteMyKind);
  const { language, myTravel } = settings;

  const field = (
    ride: RideType,
    key: string,
    label: string,
    value: number,
    min = 0,
    max = 10_000,
  ) => (
    <AmountField
      key={key}
      label={label}
      value={value}
      max={max}
      onChange={(amount) => {
        if (amount === null || amount < min) return;
        changeSettings({ myTravel: { ...myTravel, [ride]: { ...myTravel[ride], [key]: amount } } });
      }}
    />
  );
  const fieldsFor = (ride: RideType) => {
    if (ride === 'commute') {
      const e = rules.travel.commute;
      return [
        field(ride, 'cityKmh', words.cityKmh, e.cityKmh, 1, 150),
        field(ride, 'waitMinutes', words.waitMinutes, e.waitMinutes, 0, 120),
        field(ride, 'baseFare', words.baseFare, e.baseFare),
        field(ride, 'perKm', words.perKmFare, e.perKm),
      ];
    }
    const e = rules.travel[ride];
    return [
      field(ride, 'cityKmh', words.cityKmh, e.cityKmh, 1, 150),
      field(ride, 'perKm', words.perKmGas, e.perKm),
      field(ride, 'parkFee', words.parkFee, e.parkFee),
    ];
  };

  return (
    <Screen title={words.title} tint={color.sky}>
      <Card>
        <Sign size={17}>{words.rules(rules.revision, rules.updated)}</Sign>
        <Body size={15}>{words.states[check]}</Body>
        <Row style={styles.top}>
          <Button
            label={words.check}
            size={15}
            tint={color.yellow}
            isDisabled={check === 'checking'}
            onPress={() => void updateRules()}
          />
        </Row>
      </Card>

      <Notice>{words.guess}</Notice>
      {RIDES.map((ride) => {
        const percent = Math.round((rules.pace.estimate[ride] - 1) * 100);
        const isChanged = Object.keys(myTravel[ride]).length > 0;
        return (
          <Card key={ride} style={styles.ride}>
            <Sign size={19}>{text.ride[ride]}</Sign>
            {rules.pace.estimate[ride] === 1 ? null : (
              <Body size={15}>{words.learned(percent)}</Body>
            )}
            <View style={styles.fields}>
              {fieldsFor(ride).map((item) => (
                <View key={item.key} style={styles.field}>
                  {item}
                </View>
              ))}
            </View>
            {isChanged ? (
              <Row>
                <Button
                  label={words.reset}
                  size={14}
                  onPress={() => changeSettings({ myTravel: { ...myTravel, [ride]: {} } })}
                />
              </Row>
            ) : null}
          </Card>
        );
      })}

      <Sign size={19}>{words.mine}</Sign>
      {myKinds.length === 0 ? <Body>{words.noMine}</Body> : null}
      {myKinds.map((kind) => {
        const name =
          kind.name ?? bundledRules.kinds.find((k) => k.id === kind.id)?.name[language] ?? kind.id;
        return (
          <Card key={kind.id} tint={color.green} style={styles.mine}>
            <Sign size={17} style={shared.fill}>
              {name}
            </Sign>
            <Card label={text.common.remove(name)} onPress={() => deleteMyKind(kind.id)}>
              <Body size={16}>✕</Body>
            </Card>
          </Card>
        );
      })}

      <Sign size={19}>{words.sources}</Sign>
      <Body size={15}>
        {`${rules.holidays.source}. ${rules.vehicle.coding.source}, ${rules.vehicle.coding.checkedOn}.`}
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { marginTop: 8 },
  ride: { gap: 10 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  field: { flexGrow: 1, flexBasis: 110, flexDirection: 'row' },
  mine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
