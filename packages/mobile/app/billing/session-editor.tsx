import { useCallback, useEffect, useState, type ReactElement } from 'react';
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
  useColorScheme,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import type { BillingSession, Patient } from '@practice-manager/shared';
import { PaymentMethod, PaymentStatus } from '@practice-manager/shared';

import { createBillingSession, updateBillingSession } from '@/application-client/billing-gateway';
import { listPatientsPage } from '@/application-client/patients-gateway';
import { getAppTheme } from '../theme';

export type BillingSessionEditorProps = {
  readonly mode: 'create' | 'edit';
  readonly sessionId?: number;
  readonly initialSession?: BillingSession & { patient: Patient };
};

const METHOD_OPTIONS: readonly { value: (typeof PaymentMethod)[keyof typeof PaymentMethod]; label: string }[] = [
  { value: PaymentMethod.CASH, label: 'Espèces' },
  { value: PaymentMethod.CREDIT_CARD, label: 'Carte' },
  { value: PaymentMethod.CHECK, label: 'Chèque' },
  { value: PaymentMethod.BANK_TRANSFER, label: 'Virement' },
  { value: PaymentMethod.OTHER, label: 'Autre' },
];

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
  const router = useRouter();
  const colorScheme = useColorScheme();
  const theme = getAppTheme(colorScheme);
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
    setPaymentStatus(s.paymentStatus === PaymentStatus.PAID ? PaymentStatus.PAID : PaymentStatus.UNPAID);
    setPaymentMethod(s.paymentMethod);
    setPaidAt(s.paidAt);
    setCancelled(s.cancelled === true);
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
      Alert.alert('Erreur', 'Impossible de charger les patients.');
    } finally {
      setIsLoadingPatients(false);
    }
  }, []);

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
      Alert.alert('Patient', 'Veuillez choisir un patient.');
      return;
    }
    const duration = Math.floor(Number(durationText.trim()));
    if (!Number.isFinite(duration) || duration <= 0) {
      Alert.alert('Durée', 'Indiquez une durée positive (minutes).');
      return;
    }
    const price = parsePriceInput(priceText);
    if (!Number.isFinite(price) || price < 0) {
      Alert.alert('Montant', 'Indiquez un montant valide.');
      return;
    }
    const quantity = parseOptionalInt(quantityText);
    let nextPaidAt = paidAt;
    if (paymentStatus === PaymentStatus.PAID && (nextPaidAt == null || nextPaidAt === '')) {
      nextPaidAt = new Date().toISOString();
    }
    if (paymentStatus === PaymentStatus.UNPAID) {
      nextPaidAt = undefined;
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
          paymentStatus,
          paymentMethod,
          paidAt: nextPaidAt,
          cancelled,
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
          paymentStatus,
          paymentMethod,
          paidAt: nextPaidAt,
          cancelled,
        });
      }
      router.back();
    } catch (error) {
      console.error('Save billing session failed:', error);
      Alert.alert('Erreur', 'Enregistrement impossible.');
    } finally {
      setIsSaving(false);
    }
  };

  const inputStyle = [
    styles.input,
    {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.border,
      color: theme.colors.text,
    },
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Patient</Text>
        <Pressable
          onPress={handleOpenPatientModal}
          style={[
            styles.patientPick,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Choisir le patient"
        >
          <Text style={{ color: patientLabel ? theme.colors.text : theme.colors.textSecondary }}>
            {patientLabel.length > 0 ? patientLabel : 'Choisir un patient…'}
          </Text>
        </Pressable>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Date (ISO)</Text>
        <TextInput
          value={dateInput}
          onChangeText={setDateInput}
          style={inputStyle}
          placeholder="2026-01-15T10:00:00.000Z"
          placeholderTextColor={theme.colors.textSecondary}
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel="Date de la séance au format ISO"
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Durée (minutes)</Text>
        <TextInput
          value={durationText}
          onChangeText={setDurationText}
          style={inputStyle}
          keyboardType="number-pad"
          accessibilityLabel="Durée en minutes"
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Montant (€)</Text>
        <TextInput
          value={priceText}
          onChangeText={setPriceText}
          style={inputStyle}
          keyboardType="decimal-pad"
          accessibilityLabel="Montant"
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Quantité (optionnel)</Text>
        <TextInput
          value={quantityText}
          onChangeText={setQuantityText}
          style={inputStyle}
          keyboardType="number-pad"
          accessibilityLabel="Quantité"
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Notes</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          style={[inputStyle, styles.notes]}
          multiline
          accessibilityLabel="Notes"
        />

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Paiement</Text>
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
            accessibilityLabel="Non payé"
          >
            <Text
              style={{
                color: paymentStatus === PaymentStatus.UNPAID ? theme.colors.primaryText : theme.colors.text,
              }}
            >
              Non payé
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setPaymentStatus(PaymentStatus.PAID)}
            style={[
              styles.chip,
              {
                borderColor: theme.colors.border,
                backgroundColor:
                  paymentStatus === PaymentStatus.PAID ? theme.colors.primary : theme.colors.surface,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Payé"
          >
            <Text
              style={{
                color: paymentStatus === PaymentStatus.PAID ? theme.colors.primaryText : theme.colors.text,
              }}
            >
              Payé
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.label, { color: theme.colors.textSecondary }]}>Moyen de paiement</Text>
        <View style={styles.methodWrap}>
          {METHOD_OPTIONS.map((opt) => {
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
          <Text style={[styles.label, { color: theme.colors.text, marginBottom: 0 }]}>Annulée</Text>
          <Switch value={cancelled} onValueChange={setCancelled} accessibilityLabel="Séance annulée" />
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
          accessibilityLabel="Enregistrer la séance"
        >
          {isSaving ? (
            <ActivityIndicator color={theme.colors.primaryText} />
          ) : (
            <Text style={[styles.saveBtnText, { color: theme.colors.primaryText }]}>Enregistrer</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => router.back()}
          style={styles.cancelBtn}
          accessibilityRole="button"
          accessibilityLabel="Annuler"
        >
          <Text style={[styles.cancelBtnText, { color: theme.colors.textSecondary }]}>Annuler</Text>
        </Pressable>
      </ScrollView>

      <Modal visible={isPatientModalOpen} animationType="slide" onRequestClose={() => setIsPatientModalOpen(false)}>
        <View style={[styles.modalRoot, { backgroundColor: theme.colors.background }]}>
          <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Choisir un patient</Text>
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
                  accessibilityLabel={`Patient ${item.firstName} ${item.lastName}`}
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
            accessibilityLabel="Fermer"
          >
            <Text style={{ color: theme.colors.text }}>Fermer</Text>
          </Pressable>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 32 },
  label: { fontSize: 13, marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  notes: { minHeight: 80, textAlignVertical: 'top' },
  patientPick: {
    borderWidth: 1,
    borderRadius: 12,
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
