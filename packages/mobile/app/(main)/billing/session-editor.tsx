import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { BillingSession, Patient } from '@practice-manager/shared';
import { PaymentMethod, PaymentStatus } from '@practice-manager/shared';

import { createBillingSession, updateBillingSession } from '@/application-client/billing-gateway';
import { listPatientsPage } from '@/application-client/patients-gateway';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getListCardStyle } from '../../theme-styles';

export type BillingSessionEditorProps = {
  readonly mode: 'create' | 'edit';
  readonly sessionId?: number;
  readonly initialSession?: BillingSession & { patient: Patient };
};

const parsePriceInput = (raw: string): number => {
  const normalized = raw.trim().replace(',', '.');
  return Number(normalized);
};

const parseOptionalInt = (raw: string): number | undefined => {
  const t = raw.trim();
  if (t.length === 0) {
    return undefined;
  }
  const n = Math.floor(Number(t));
  return Number.isFinite(n) ? n : undefined;
};

export const BillingSessionEditor = (props: BillingSessionEditorProps): ReactElement => {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useAppTheme();
  const methodOptions = useMemo(
    (): readonly { value: (typeof PaymentMethod)[keyof typeof PaymentMethod]; label: string }[] => [
      { value: PaymentMethod.CASH, label: t('invoices.paymentMethods.cash') },
      { value: PaymentMethod.CREDIT_CARD, label: t('invoices.paymentMethods.credit_card') },
      { value: PaymentMethod.CHECK, label: t('invoices.paymentMethods.check') },
      { value: PaymentMethod.BANK_TRANSFER, label: t('invoices.paymentMethods.bank_transfer') },
      { value: PaymentMethod.OTHER, label: t('invoices.paymentMethods.other') },
    ],
    [t]
  );
  const [patientId, setPatientId] = useState<number | null>(null);
  const [patientLabel, setPatientLabel] = useState('');
  const [dateInput, setDateInput] = useState(() => new Date().toISOString());
  const [durationText, setDurationText] = useState('50');
  const [priceText, setPriceText] = useState('0');
  const [quantityText, setQuantityText] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<
    typeof PaymentStatus.UNPAID | typeof PaymentStatus.PAID
  >(PaymentStatus.UNPAID);
  const [paymentMethod, setPaymentMethod] = useState<
    (typeof PaymentMethod)[keyof typeof PaymentMethod] | undefined
  >(undefined);
  const [paidAt, setPaidAt] = useState<string | undefined>(undefined);
  const [cancelled, setCancelled] = useState(false);
  const [noShow, setNoShow] = useState(false);
  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoadingPatients, setIsLoadingPatients] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (props.initialSession == null) {
      return;
    }
    const s = props.initialSession;
    setPatientId(s.patientId);
    setPatientLabel(`${s.patient.firstName} ${s.patient.lastName}`.trim());
    setDateInput(s.date);
    setDurationText(String(Math.floor(s.duration)));
    setPriceText(String(s.price));
    setQuantityText(s.quantity != null ? String(s.quantity) : '');
    setNotes(s.notes ?? '');
    const attendanceBlocksPayment = s.cancelled === true || s.noShow === true;
    setPaymentStatus(
      !attendanceBlocksPayment && s.paymentStatus === PaymentStatus.PAID
        ? PaymentStatus.PAID
        : PaymentStatus.UNPAID
    );
    setPaymentMethod(attendanceBlocksPayment ? undefined : s.paymentMethod);
    setPaidAt(attendanceBlocksPayment ? undefined : s.paidAt);
    setCancelled(s.cancelled === true);
    setNoShow(s.noShow === true);
  }, [props.initialSession]);

  const loadPatients = useCallback(async (): Promise<void> => {
    setIsLoadingPatients(true);
    try {
      const page = await listPatientsPage({
        searchQuery: '',
        sortBy: 'lastname-asc',
        page: 0,
        pageSize: 400,
      });
      setPatients(page.patients);
    } catch (error) {
      console.error('Failed to load patients for billing:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.billingEditor.loadPatientsError'));
    } finally {
      setIsLoadingPatients(false);
    }
  }, [t]);

  const handleOpenPatientModal = (): void => {
    setIsPatientModalOpen(true);
    void loadPatients();
  };

  const handleSelectPatient = (patient: Patient): void => {
    setPatientId(patient.id ?? null);
    setPatientLabel(`${patient.firstName} ${patient.lastName}`.trim());
    setIsPatientModalOpen(false);
  };

  const handleSave = async (): Promise<void> => {
    if (patientId == null) {
      Alert.alert(
        t('mobile.screens.billingEditor.choosePatientTitle'),
        t('mobile.screens.billingEditor.choosePatientBody')
      );
      return;
    }
    const duration = Math.floor(Number(durationText.trim()));
    if (!Number.isFinite(duration) || duration <= 0) {
      Alert.alert(t('mobile.screens.billingEditor.durationTitle'), t('mobile.screens.billingEditor.durationBody'));
      return;
    }
    const price = parsePriceInput(priceText);
    if (!Number.isFinite(price) || price < 0) {
      Alert.alert(t('mobile.screens.billingEditor.amountTitle'), t('mobile.screens.billingEditor.amountBody'));
      return;
    }
    const quantity = parseOptionalInt(quantityText);
    const nextPaymentStatus = cancelled || noShow ? PaymentStatus.UNPAID : paymentStatus;
    let nextPaidAt = paidAt;
    let nextPaymentMethod = paymentMethod;
    if (nextPaymentStatus === PaymentStatus.UNPAID) {
      nextPaidAt = undefined;
      nextPaymentMethod = undefined;
    } else if (nextPaidAt == null || nextPaidAt === '') {
      nextPaidAt = new Date().toISOString();
    }
    setIsSaving(true);
    try {
      if (props.mode === 'create') {
        await createBillingSession({
          patientId,
          date: dateInput.trim(),
          duration,
          price,
          quantity,
          notes: notes.trim().length > 0 ? notes.trim() : undefined,
          paymentStatus: nextPaymentStatus,
          paymentMethod: nextPaymentMethod,
          paidAt: nextPaidAt,
          cancelled,
          noShow,
        });
      } else {
        if (props.sessionId == null) {
          throw new Error('Missing session id');
        }
        await updateBillingSession(props.sessionId, {
          patientId,
          date: dateInput.trim(),
          duration,
          price,
          quantity,
          notes: notes.trim().length > 0 ? notes.trim() : undefined,
          paymentStatus: nextPaymentStatus,
          paymentMethod: nextPaymentMethod,
          paidAt: nextPaidAt,
          cancelled,
          noShow,
        });
      }
      router.back();
    } catch (error) {
      console.error('Save billing session failed:', error);
      Alert.alert(t('mobile.settings.alerts.errorTitle'), t('mobile.screens.errors.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: theme.colors.surfaceMuted,
      borderColor: theme.colors.borderSubtle,
      color: theme.colors.text,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={[getListCardStyle(theme, false), styles.sectionCard]}>
          <Text style={[styles.sectionKicker, { color: theme.colors.textTertiary }]}>
            {t('mobile.screens.billingEditor.sectionSession')}
          </Text>
          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('common.patient')}</Text>
          <Pressable
            onPress={handleOpenPatientModal}
            style={[
              styles.patientPick,
              {
                backgroundColor: theme.colors.surfaceMuted,
                borderColor: theme.colors.borderSubtle,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.billingEditor.pickPatientA11y')}
          >
            <Text style={{ color: patientLabel ? theme.colors.text : theme.colors.textSecondary }}>
              {patientLabel.length > 0 ? patientLabel : t('mobile.screens.billingEditor.pickPatient')}
            </Text>
          </Pressable>

          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
            {t('mobile.screens.billingEditor.dateIso')}
          </Text>
        <TextInput
          value={dateInput}
          onChangeText={setDateInput}
          style={inputStyle}
          placeholder={t('mobile.screens.billingEditor.dateIsoPlaceholder')}
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={t('mobile.screens.billingEditor.dateIsoA11y')}
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.billingEditor.durationMinutes')}
        </Text>
        <TextInput
          value={durationText}
          onChangeText={setDurationText}
          style={inputStyle}
          keyboardType="number-pad"
          accessibilityLabel={t('mobile.screens.billingEditor.durationA11y')}
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.billingEditor.amountEuro')}
        </Text>
        <TextInput
          value={priceText}
          onChangeText={setPriceText}
          style={inputStyle}
          keyboardType="decimal-pad"
          accessibilityLabel={t('mobile.screens.billingEditor.amountA11y')}
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>
          {t('mobile.screens.billingEditor.quantityOptional')}
        </Text>
        <TextInput
          value={quantityText}
          onChangeText={setQuantityText}
          style={inputStyle}
          keyboardType="number-pad"
          accessibilityLabel={t('mobile.screens.billingEditor.quantityA11y')}
        />

          <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('common.notes')}</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            style={[inputStyle, styles.notes]}
            multiline
            accessibilityLabel={t('common.notes')}
          />
        </View>

        <View style={[getListCardStyle(theme, false), styles.sectionCard]}>
          <Text style={[styles.sectionKicker, { color: theme.colors.textTertiary }]}>
            {t('mobile.screens.billingEditor.sectionPayment')}
          </Text>
          <Text style={[styles.label, { color: theme.colors.textSecondary, marginTop: 0 }]}>
            {t('mobile.screens.billingEditor.status')}
          </Text>
        <View style={styles.row}>
          <Pressable
            onPress={() => setPaymentStatus(PaymentStatus.UNPAID)}
            style={[
              styles.chip,
              {
                borderColor: theme.colors.border,
                backgroundColor:
                  paymentStatus === PaymentStatus.UNPAID ? theme.colors.primary : theme.colors.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.billingEditor.unpaidA11y')}
          >
            <Text
              style={{
                color: paymentStatus === PaymentStatus.UNPAID ? theme.colors.primaryText : theme.colors.text,
              }}
            >
              {t('billing.unpaid')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (cancelled || noShow) {
                return;
              }
              setPaymentStatus(PaymentStatus.PAID);
            }}
            style={[
              styles.chip,
              {
                borderColor: theme.colors.border,
                backgroundColor:
                  paymentStatus === PaymentStatus.PAID ? theme.colors.primary : theme.colors.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.billingEditor.paidA11y')}
          >
            <Text
              style={{
                color: paymentStatus === PaymentStatus.PAID ? theme.colors.primaryText : theme.colors.text,
              }}
            >
              {t('billing.paid')}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>{t('billing.paymentMethod')}</Text>
        <View style={styles.methodWrap}>
          {methodOptions.map((opt) => {
            const selected = paymentMethod === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setPaymentMethod(selected ? undefined : opt.value)}
                style={[
                  styles.methodChip,
                  {
                    borderColor: theme.colors.border,
                    backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
              >
                <Text
                  style={{
                    color: selected ? theme.colors.primaryText : theme.colors.text,
                    fontSize: 13,
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

          <View style={styles.cancelRow}>
            <Text style={[styles.label, { color: theme.colors.text, marginBottom: 0 }]}>
              {t('mobile.screens.billingEditor.cancelledRow')}
            </Text>
            <Switch
              value={cancelled}
              onValueChange={value => {
                setCancelled(value);
                if (value) {
                  setNoShow(false);
                  setPaymentStatus(PaymentStatus.UNPAID);
                  setPaymentMethod(undefined);
                  setPaidAt(undefined);
                }
              }}
              accessibilityLabel={t('mobile.screens.billingEditor.cancelledA11y')}
            />
          </View>
          <View style={styles.cancelRow}>
            <Text style={[styles.label, { color: theme.colors.text, marginBottom: 0 }]}>
              {t('mobile.screens.billingEditor.noShowRow')}
            </Text>
            <Switch
              value={noShow}
              onValueChange={value => {
                setNoShow(value);
                if (value) {
                  setCancelled(false);
                  setPaymentStatus(PaymentStatus.UNPAID);
                  setPaymentMethod(undefined);
                  setPaidAt(undefined);
                }
              }}
              accessibilityLabel={t('mobile.screens.billingEditor.noShowA11y')}
            />
          </View>
        </View>

        <Pressable
          onPress={() => void handleSave()}
          disabled={isSaving}
          style={[
            styles.saveBtn,
            {
              backgroundColor: theme.colors.primary,
              opacity: isSaving ? 0.6 : 1,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.billingEditor.saveSessionA11y')}
        >
          {isSaving ? (
            <ActivityIndicator color={theme.colors.primaryText} />
          ) : (
            <Text style={[styles.saveBtnText, { color: theme.colors.primaryText }]}>{t('common.save')}</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => router.back()}
          style={styles.cancelBtn}
          accessibilityRole="button"
          accessibilityLabel={t('mobile.screens.billingEditor.cancelA11y')}
        >
          <Text style={[styles.cancelBtnText, { color: theme.colors.textSecondary }]}>
            {t('common.cancel')}
          </Text>
        </Pressable>
      </ScrollView>

      <Modal visible={isPatientModalOpen} animationType="slide" onRequestClose={() => setIsPatientModalOpen(false)}>
        <View style={[styles.modalRoot, { backgroundColor: theme.colors.background }]}>
          <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
            {t('mobile.screens.billingEditor.modalPickTitle')}
          </Text>
          {isLoadingPatients ? (
            <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 24 }} />
          ) : (
            <FlatList
              data={patients}
              keyExtractor={(item) => (item.id ?? 0).toString()}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => handleSelectPatient(item)}
                  style={[styles.patientRow, { borderBottomColor: theme.colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('mobile.screens.billingEditor.patientRowA11y', {
                    name: `${item.firstName} ${item.lastName}`,
                  })}
                >
                  <Text style={{ color: theme.colors.text }}>
                    {item.firstName} {item.lastName}
                  </Text>
                </Pressable>
              )}
            />
          )}
          <Pressable
            onPress={() => setIsPatientModalOpen(false)}
            style={[styles.modalClose, { backgroundColor: theme.colors.surface }]}
            accessibilityRole="button"
            accessibilityLabel={t('mobile.screens.billingEditor.closeModalA11y')}
          >
            <Text style={{ color: theme.colors.text }}>{t('mobile.screens.billingEditor.closeModal')}</Text>
          </Pressable>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  sectionCard: {
    marginBottom: 16,
  },
  sectionKicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginBottom: 10,
  },
  label: { fontSize: 13, marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  notes: { minHeight: 80, textAlignVertical: 'top' },
  patientPick: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  row: { flexDirection: 'row', gap: 10, marginTop: 4 },
  chip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  methodWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  methodChip: {
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  cancelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
  },
  saveBtn: {
    marginTop: 24,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 17, fontWeight: '600' },
  cancelBtn: { marginTop: 16, alignItems: 'center', padding: 8 },
  cancelBtnText: { fontSize: 16 },
  modalRoot: { flex: 1, paddingTop: 48, paddingHorizontal: 16 },
  modalTitle: { fontSize: 18, fontWeight: '600', marginBottom: 12 },
  patientRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalClose: {
    marginTop: 16,
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
});
