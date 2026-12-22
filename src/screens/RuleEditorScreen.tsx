import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Button, Chip, Field, NumberField, Screen, T, useConfirm } from '../design';
import { PLATFORMS } from '../domain/defaults';
import { autoRuleLabel, describeRule, METRICS, newCustomRule, OPERATORS, validateRuleDraft } from '../domain/rules';
import { Metric, PLATFORM_IDS } from '../domain/types';
import { RootStackParamList } from '../navigation/types';
import { useSettings } from '../state/settingsStore';
import { useUi } from '../state/uiStore';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const METRIC_KEYS = Object.keys(METRICS) as Metric[];

export function RuleEditorScreen() {
  const nav = useNavigation<Nav>();
  const params = useRoute<RouteProp<RootStackParamList, 'RuleEditor'>>().params;
  const existing = useSettings(s => s.filters.customRules.find(r => r.id === params?.id));
  const upsert = useSettings(s => s.upsertCustomRule);
  const remove = useSettings(s => s.removeCustomRule);
  const toast = useUi(s => s.toast);
  const { ask, node } = useConfirm();
  const [rule, setRule] = useState(() => existing ?? newCustomRule({ metric: 'tripKm', op: '>=', value: 3 }));
  const [touched, setTouched] = useState(false);
  const error = validateRuleDraft(rule);
  const label = rule.label.trim() || autoRuleLabel(rule);

  const pickMetric = (m: Metric) => setRule(r => ({ ...r, metric: m, op: METRICS[m].higherIsBetter ? '>=' : '<=' }));
  const save = () => {
    setTouched(true);
    if (error) return;
    upsert({ ...rule, label });
    toast('success', existing ? 'Rule updated' : 'Rule added');
    nav.goBack();
  };

  return (
    <Screen back testID="screen-rule-editor" kicker="Custom rule" title={existing ? 'Edit rule' : 'New rule'} footer={<Button testID="rule-save" label="Save rule" onPress={save} />}>
      {node}
      <Field testID="rule-name" label="Name (optional)" value={rule.label} onChangeText={t => setRule(r => ({ ...r, label: t }))} placeholder={autoRuleLabel(rule)} maxLength={40} />
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Measure</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {METRIC_KEYS.map(m => <Chip key={m} testID={`rule-m-${m}`} label={METRICS[m].name} selected={rule.metric === m} onPress={() => pickMetric(m)} />)}
      </View>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Must be</T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 20 }}>
        {OPERATORS.map(o => <Chip key={o} testID={`rule-op-${o}`} label={o === '>=' ? 'At least' : o === '>' ? 'More than' : o === '<=' ? 'At most' : 'Less than'} selected={rule.op === o} onPress={() => setRule(r => ({ ...r, op: o }))} />)}
      </View>
      <NumberField testID="rule-value" label={`Value (${METRICS[rule.metric].unitHint})`} value={rule.value} onChange={v => setRule(r => ({ ...r, value: v ?? 0 }))} hint={touched ? error ?? undefined : undefined} />
      <T v="label" color="muted" style={{ marginBottom: 8 }}>If it fails</T>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
        <Chip testID="rule-must" label="Reject (required)" selected={rule.strictness === 'must'} onPress={() => setRule(r => ({ ...r, strictness: 'must' }))} />
        <Chip testID="rule-prefer" label="Review (preferred)" selected={rule.strictness === 'prefer'} onPress={() => setRule(r => ({ ...r, strictness: 'prefer' }))} />
      </View>
      <T v="caption" color="dim" style={{ marginBottom: 20 }}>Required rules block auto-accept and alert as Skip. Preferred rules downgrade the offer to Review.</T>
      <T v="label" color="muted" style={{ marginBottom: 8 }}>Applies to</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        <Chip testID="rule-plat-any" label="All platforms" selected={rule.platform === 'any'} onPress={() => setRule(r => ({ ...r, platform: 'any' }))} />
        {PLATFORM_IDS.map(id => <Chip key={id} testID={`rule-plat-${id}`} label={PLATFORMS[id].name} selected={rule.platform === id} onPress={() => setRule(r => ({ ...r, platform: id }))} />)}
      </View>
      <T v="bodyStrong">{describeRule(rule)}</T>
      {existing ? (
        <View style={{ marginTop: 24 }}>
          <Button testID="rule-delete" label="Delete rule" variant="danger" icon="trash" onPress={() => ask({ title: 'Delete this rule?', body: 'Offers will no longer be checked against it.', confirmLabel: 'Delete', danger: true }, () => { remove(existing.id); toast('success', 'Rule deleted'); nav.goBack(); })} />
        </View>
      ) : null}
    </Screen>
  );
}
