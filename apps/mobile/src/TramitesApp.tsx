import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as SecureStore from 'expo-secure-store';
import * as Sharing from 'expo-sharing';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  apiRequest,
  API_URL,
  type Assignee,
  type CaseDetail,
  type CaseSummary,
  type Identity,
  type NotificationInbox,
  type NotificationItem,
  type NotificationPreferences,
  type Session,
  type WorkflowSummary,
} from './api';

const TOKEN_KEY = 'tramites_access_token';

type Screen = 'home' | 'new' | 'detail' | 'notifications';

export default function TramitesApp() {
  const [token, setToken] = useState<string | null>(null);
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [screen, setScreen] = useState<Screen>('home');
  const [cases, setCases] = useState<CaseSummary[]>([]);
  const [activeCase, setActiveCase] = useState<CaseDetail | null>(null);
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [assignees, setAssignees] = useState<Assignee[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [emailNotificationsEnabled, setEmailNotificationsEnabled] = useState(true);
  const [selectedWorkflow, setSelectedWorkflow] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<DocumentPicker.DocumentPickerAsset[]>([]);
  const [note, setNote] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [registerMode, setRegisterMode] = useState(false);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const isStaff = Boolean(identity?.permissions.includes('cases:manage'));
  const canCreate = Boolean(identity?.permissions.includes('cases:create'));
  const canComment = Boolean(identity?.permissions.includes('cases:comment'));
  const stageLabels = useMemo(
    () => new Map(activeCase?.workflow.configuration.stages.map((stage) => [stage.key, stage.label]) ?? []),
    [activeCase],
  );

  useEffect(() => {
    void restoreSession();
  }, []);

  async function restoreSession(): Promise<void> {
    try {
      const storedToken = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!storedToken) return;
      const profile = await apiRequest<Identity>('/auth/me', storedToken);
      setToken(storedToken);
      setIdentity(profile);
      await refreshCases(storedToken);
      await refreshNotifications(storedToken);
    } catch {
      await SecureStore.deleteItemAsync(TOKEN_KEY);
    } finally {
      setLoading(false);
    }
  }

  async function refreshCases(activeToken = token): Promise<void> {
    if (!activeToken) return;
    const items = await apiRequest<CaseSummary[]>('/cases', activeToken);
    setCases(items);
  }

  async function refreshNotifications(activeToken = token): Promise<void> {
    if (!activeToken) return;
    const inbox = await apiRequest<NotificationInbox>('/notifications', activeToken);
    setNotifications(inbox.items);
    setUnreadCount(inbox.unreadCount);
  }

  async function refreshNotificationPreferences(activeToken = token): Promise<void> {
    if (!activeToken) return;
    const preferences = await apiRequest<NotificationPreferences>('/notifications/preferences', activeToken);
    setEmailNotificationsEnabled(preferences.emailNotificationsEnabled);
  }

  async function authenticate(): Promise<void> {
    setSubmitting(true);
    setMessage('');
    try {
      if (registerMode && password !== passwordConfirmation) {
        throw new Error('Las contraseñas no coinciden.');
      }
      const route = registerMode ? '/auth/register' : '/auth/login';
      const session = await apiRequest<Session>(route, undefined, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      await SecureStore.setItemAsync(TOKEN_KEY, session.accessToken);
      setToken(session.accessToken);
      const profile = await apiRequest<Identity>('/auth/me', session.accessToken);
      setIdentity(profile);
      await refreshCases(session.accessToken);
      await refreshNotifications(session.accessToken);
      setPassword('');
      setPasswordConfirmation('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    } finally {
      setSubmitting(false);
      setLoading(false);
    }
  }

  async function logout(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setToken(null);
    setIdentity(null);
    setActiveCase(null);
    setScreen('home');
    setMessage('');
  }

  async function openNewCase(): Promise<void> {
    if (!token) return;
    setLoading(true);
    setMessage('');
    try {
      const available = await apiRequest<WorkflowSummary[]>('/workflows', token);
      setWorkflows(available.filter((workflow) => workflow.configuration));
      setSelectedWorkflow(available.find((workflow) => workflow.configuration)?.key ?? '');
      setScreen('new');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudieron cargar los tipos de trámite.');
    } finally {
      setLoading(false);
    }
  }

  async function openCase(id: string): Promise<void> {
    if (!token) return;
    setLoading(true);
    setMessage('');
    try {
      const record = await apiRequest<CaseDetail>(`/cases/${id}`, token);
      setActiveCase(record);
      if (identity?.permissions.includes('cases:manage')) {
        setAssignees(await apiRequest<Assignee[]>('/users/assignees', token));
      } else {
        setAssignees([]);
      }
      setScreen('detail');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo abrir el expediente.');
    } finally {
      setLoading(false);
    }
  }

  async function openNotifications(): Promise<void> {
    if (!token) return;
    setLoading(true);
    setMessage('');
    try {
      await refreshNotifications(token);
      await refreshNotificationPreferences(token);
      setScreen('notifications');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudieron cargar los avisos.');
    } finally {
      setLoading(false);
    }
  }

  async function openNotification(notification: NotificationItem): Promise<void> {
    if (!token) return;
    try {
      if (!notification.readAt) {
        await apiRequest(`/notifications/${notification.id}/read`, token, { method: 'PATCH' });
        await refreshNotifications(token);
      }
      if (notification.caseFileId) await openCase(notification.caseFileId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo abrir el aviso.');
    }
  }

  async function markAllNotificationsRead(): Promise<void> {
    if (!token) return;
    try {
      await apiRequest('/notifications/read-all', token, { method: 'PATCH' });
      await refreshNotifications(token);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudieron marcar los avisos.');
    }
  }

  async function updateEmailPreference(enabled: boolean): Promise<void> {
    if (!token) return;
    setEmailNotificationsEnabled(enabled);
    try {
      const preferences = await apiRequest<NotificationPreferences>('/notifications/preferences', token, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emailNotificationsEnabled: enabled }),
      });
      setEmailNotificationsEnabled(preferences.emailNotificationsEnabled);
      setMessage('Preferencia de correo guardada.');
    } catch (error) {
      setEmailNotificationsEnabled(!enabled);
      setMessage(error instanceof Error ? error.message : 'No se pudo guardar la preferencia.');
    }
  }

  async function selectDocuments(): Promise<void> {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (!result.canceled) setSelectedFiles(result.assets);
    } catch {
      setMessage('No se pudieron seleccionar los documentos.');
    }
  }

  async function uploadFile(caseId: string, asset: DocumentPicker.DocumentPickerAsset): Promise<void> {
    if (!token) return;
    const data = new FormData();
    data.append('file', {
      uri: asset.uri,
      name: asset.name,
      type: asset.mimeType ?? 'application/octet-stream',
    } as unknown as Blob);
    await apiRequest(`/cases/${caseId}/attachments`, token, { method: 'POST', body: data });
  }

  async function createCase(): Promise<void> {
    if (!token) return;
    setSubmitting(true);
    setMessage('');
    let created: { id: string; caseNumber: string } | null = null;
    try {
      const createdCase = await apiRequest<{ id: string; caseNumber: string }>('/cases', token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workflowKey: selectedWorkflow, subject, description }),
      });
      created = createdCase;
      for (const asset of selectedFiles) await uploadFile(createdCase.id, asset);
      setSubject('');
      setDescription('');
      setSelectedFiles([]);
      await refreshCases(token);
      await openCase(createdCase.id);
    } catch (error) {
      if (created) {
        setMessage(`La solicitud ${created.caseNumber} se creó; algún documento no pudo cargarse. Puedes adjuntarlo desde el detalle.`);
        await refreshCases(token);
        await openCase(created.id);
        setMessage(`La solicitud ${created.caseNumber} se creó; algún documento no pudo cargarse. Puedes adjuntarlo desde el detalle.`);
      } else {
        setMessage(error instanceof Error ? error.message : 'No se pudo crear la solicitud.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function performAction(action: () => Promise<unknown>): Promise<void> {
    setSubmitting(true);
    setMessage('Guardando…');
    try {
      await action();
      if (activeCase) await openCase(activeCase.id);
      await refreshCases();
      await refreshNotifications();
      setNote('');
      setMessage('Cambios guardados.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo completar la operación.');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitObservation(): Promise<void> {
    if (!activeCase || !token) return;
    await performAction(() => apiRequest(`/cases/${activeCase.id}/observations`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    }));
  }

  async function requestInformation(): Promise<void> {
    if (!activeCase || !token) return;
    await performAction(() => apiRequest(`/cases/${activeCase.id}/information-requests`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note }),
    }));
  }

  async function assignCase(assigneeId: string): Promise<void> {
    if (!activeCase || !token) return;
    await performAction(() => apiRequest(`/cases/${activeCase.id}/assignment`, token, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignedUserId: assigneeId }),
    }));
  }

  async function changeStage(stageKey: string): Promise<void> {
    if (!activeCase || !token) return;
    await performAction(() => apiRequest(`/cases/${activeCase.id}/stage`, token, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toStageKey: stageKey, note: note || undefined }),
    }));
  }

  async function closeCase(): Promise<void> {
    if (!activeCase || !token) return;
    await performAction(() => apiRequest(`/cases/${activeCase.id}/close`, token, { method: 'POST' }));
  }

  async function addAttachment(): Promise<void> {
    if (!activeCase || !token) return;
    setSubmitting(true);
    setMessage('');
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      await uploadFile(activeCase.id, result.assets[0]);
      await openCase(activeCase.id);
      await refreshCases();
      setMessage('Documento adjuntado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo adjuntar el documento.');
    } finally {
      setSubmitting(false);
    }
  }

  async function downloadAttachment(file: CaseDetail['attachments'][number]): Promise<void> {
    if (!activeCase || !token) return;
    const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
    if (!directory) {
      setMessage('No se encontró una ubicación temporal para descargar el documento.');
      return;
    }
    try {
      const destination = `${directory}${file.id}-${encodeURIComponent(file.originalName)}`;
      const result = await FileSystem.downloadAsync(
        `${API_URL}/cases/${activeCase.id}/attachments/${file.id}`,
        destination,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      if (result.status < 200 || result.status >= 300) throw new Error('No se pudo descargar el documento.');
      await Sharing.shareAsync(result.uri, { mimeType: file.contentType, dialogTitle: file.originalName });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo abrir el documento.');
    }
  }

  if (loading) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.safeArea}><ActivityIndicator accessibilityLabel="Cargando" /></SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!identity || !token) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.safeArea}>
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            <Text style={styles.eyebrow}>PORTAL DE TRÁMITES</Text>
            <Text style={styles.title}>{registerMode ? 'Crear cuenta' : 'Iniciar sesión'}</Text>
            {registerMode ? <Text style={styles.subtitle}>Se creará una cuenta de solicitante para esta entidad.</Text> : null}
            <TextInput
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="Correo electrónico"
              style={styles.input}
              value={email}
            />
            <TextInput
              autoComplete={registerMode ? 'new-password' : 'current-password'}
              onChangeText={setPassword}
              placeholder={registerMode ? 'Contraseña (mínimo 12 caracteres)' : 'Contraseña'}
              secureTextEntry
              style={styles.input}
              value={password}
            />
            {registerMode ? (
              <TextInput
                autoComplete="new-password"
                onChangeText={setPasswordConfirmation}
                placeholder="Repetir contraseña"
                secureTextEntry
                style={styles.input}
                value={passwordConfirmation}
              />
            ) : null}
            {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
            <Pressable disabled={submitting || !email || !password} onPress={() => void authenticate()} style={styles.button}>
              <Text style={styles.buttonText}>{submitting ? 'Procesando…' : registerMode ? 'Crear cuenta' : 'Continuar'}</Text>
            </Pressable>
            <Pressable onPress={() => { setRegisterMode(!registerMode); setMessage(''); }} style={styles.linkButton}>
              <Text style={styles.linkText}>{registerMode ? 'Ya tengo una cuenta' : 'Crear una cuenta de solicitante'}</Text>
            </Pressable>
            <Text style={styles.footer}>Acceso protegido · Entidad</Text>
          </ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.topBar}>
            <View>
              <Text style={styles.eyebrow}>PORTAL DE TRÁMITES</Text>
              <Text style={styles.titleSmall}>{screen === 'detail' ? 'Detalle' : screen === 'new' ? 'Nueva solicitud' : screen === 'notifications' ? 'Avisos' : isStaff ? 'Consola interna' : 'Mis trámites'}</Text>
            </View>
            <Pressable onPress={() => void logout()}><Text style={styles.linkText}>Salir</Text></Pressable>
          </View>
          <Text style={styles.subtitle}>{identity.email}</Text>
          {message ? <Text accessibilityRole="alert" style={styles.message}>{message}</Text> : null}

          {screen === 'home' ? (
            <View style={styles.card}>
              <Text style={styles.heading}>{isStaff ? 'Expedientes' : 'Mis solicitudes'}</Text>
              <ActionButton label={`Bandeja de avisos${unreadCount ? ` (${unreadCount})` : ''}`} secondary onPress={() => void openNotifications()} />
              {canCreate ? <ActionButton label="Iniciar un trámite" onPress={() => void openNewCase()} /> : null}
              {!cases.length ? <Text style={styles.subtitle}>No hay expedientes para mostrar.</Text> : null}
              {cases.map((item) => (
                <Pressable key={item.id} onPress={() => void openCase(item.id)} style={styles.caseItem}>
                  <Text style={styles.caseTitle}>{item.caseNumber} · {item.subject}</Text>
                  <Text style={styles.subtitle}>{statusLabel(item.status)} · {item.currentStageKey}</Text>
                  <Text style={styles.smallText}>{item.assignedUserId ? `Responsable: ${item.assignedUserId.slice(0, 8)}` : 'Sin responsable'}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {screen === 'notifications' ? (
            <View style={styles.card}>
              <ActionButton label="← Volver" secondary onPress={() => setScreen('home')} />
              <Text style={styles.heading}>Bandeja de notificaciones</Text>
              <Text style={styles.subtitle}>{unreadCount} aviso(s) sin leer</Text>
              <ActionButton label="Marcar todo como leído" secondary onPress={() => void markAllNotificationsRead()} disabled={!unreadCount} />
              <View style={styles.preferenceRow}>
                <Text style={[styles.subtitle, styles.preferenceText]}>Enviar una copia por correo</Text>
                <Switch value={emailNotificationsEnabled} onValueChange={(enabled) => void updateEmailPreference(enabled)} />
              </View>
              <Text style={styles.smallText}>La bandeja de avisos permanece activa aunque desactives el correo.</Text>
              {!notifications.length ? <Text style={styles.subtitle}>No tienes avisos por el momento.</Text> : null}
              {notifications.map((notification) => (
                <Pressable key={notification.id} onPress={() => void openNotification(notification)} style={[styles.caseItem, !notification.readAt && styles.unreadItem]}>
                  <Text style={styles.caseTitle}>{notification.title}</Text>
                  <Text style={styles.subtitle}>{notification.body}</Text>
                  <Text style={styles.smallText}>{new Date(notification.createdAt).toLocaleString('es')}{notification.readAt ? '' : ' · Sin leer'}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {screen === 'new' ? (
            <View style={styles.card}>
              <ActionButton label="← Volver" secondary onPress={() => setScreen('home')} />
              <Text style={styles.heading}>Iniciar un trámite</Text>
              <Text style={styles.fieldLabel}>Tipo de trámite</Text>
              {workflows.map((workflow) => (
                <Pressable key={workflow.id} onPress={() => setSelectedWorkflow(workflow.key)} style={[styles.choice, selectedWorkflow === workflow.key && styles.choiceSelected]}>
                  <Text style={styles.caseTitle}>{workflow.label}</Text>
                  <Text style={styles.smallText}>Flujo versión {workflow.currentVersion}</Text>
                </Pressable>
              ))}
              <TextInput onChangeText={setSubject} placeholder="Asunto" style={styles.input} value={subject} maxLength={200} />
              <TextInput
                multiline
                numberOfLines={5}
                onChangeText={setDescription}
                placeholder="Describe tu solicitud"
                style={[styles.input, styles.multiline]}
                value={description}
                maxLength={10000}
              />
              <ActionButton label={selectedFiles.length ? `${selectedFiles.length} documento(s) seleccionado(s)` : 'Seleccionar documentos'} secondary onPress={() => void selectDocuments()} />
              {selectedFiles.map((file) => <Text key={file.uri} style={styles.smallText}>• {file.name}</Text>)}
              <ActionButton label={submitting ? 'Enviando…' : 'Enviar solicitud'} onPress={() => void createCase()} disabled={submitting || !selectedWorkflow || subject.trim().length < 3 || description.trim().length < 10} />
            </View>
          ) : null}

          {screen === 'detail' && activeCase ? (
            <View style={styles.card}>
              <ActionButton label="← Volver" secondary onPress={() => setScreen('home')} />
              <Text style={styles.eyebrow}>{activeCase.caseNumber} · Flujo v{activeCase.workflow.version}</Text>
              <Text style={styles.heading}>{activeCase.subject}</Text>
              <Text style={styles.status}>{statusLabel(activeCase.status)}</Text>
              <Text style={styles.fieldLabel}>Etapa: {stageLabels.get(activeCase.currentStageKey) ?? activeCase.currentStageKey}</Text>
              <Text style={styles.subtitle}>Ingreso: {new Date(activeCase.createdAt).toLocaleDateString('es')}</Text>
              <Text style={styles.subtitle}>Plazo: {activeCase.dueAt ? new Date(activeCase.dueAt).toLocaleDateString('es') : 'Sin plazo definido'}</Text>
              <Text style={styles.description}>{activeCase.description}</Text>

              <Text style={styles.headingSmall}>Hoja de ruta</Text>
              {activeCase.events.map((event) => (
                <View key={event.id} style={styles.timelineItem}>
                  <Text style={styles.caseTitle}>{eventLabel(event.eventType)}</Text>
                  <Text style={styles.smallText}>{new Date(event.createdAt).toLocaleString('es')} · {event.actorUserId.slice(0, 8)}</Text>
                  {event.note ? <Text style={styles.subtitle}>{event.note}</Text> : null}
                </View>
              ))}

              <Text style={styles.headingSmall}>Documentos</Text>
              {activeCase.attachments.length ? activeCase.attachments.map((file) => (
                <Pressable key={file.id} onPress={() => void downloadAttachment(file)} style={styles.attachmentButton}>
                  <Text style={styles.linkText}>{file.originalName}</Text>
                  <Text style={styles.smallText}>{formatBytes(file.sizeBytes)} · Abrir o compartir</Text>
                </Pressable>
              )) : <Text style={styles.subtitle}>Sin documentos adjuntos.</Text>}
              {activeCase.status !== 'closed' && (isStaff || canComment) ? <ActionButton label="Adjuntar documento" secondary onPress={() => void addAttachment()} disabled={submitting} /> : null}

              {identity.id === activeCase.applicantUserId && canComment && activeCase.status === 'needs_information' ? (
                <View style={styles.actionPanel}>
                  <Text style={styles.headingSmall}>Responder solicitud de información</Text>
                  <TextInput multiline onChangeText={setNote} placeholder="Tu respuesta" style={[styles.input, styles.multiline]} value={note} />
                  <ActionButton label="Enviar respuesta" onPress={() => void submitObservation()} disabled={submitting || note.trim().length < 3} />
                </View>
              ) : null}

              {isStaff && activeCase.status !== 'closed' ? (
                <View style={styles.actionPanel}>
                  <Text style={styles.headingSmall}>Gestión interna</Text>
                  <Text style={styles.fieldLabel}>Asignar responsable</Text>
                  {assignees.map((assignee) => (
                    <ActionButton key={assignee.id} label={assignee.email} secondary onPress={() => void assignCase(assignee.id)} disabled={submitting || assignee.id === activeCase.assignedUserId} />
                  ))}
                  <Text style={styles.fieldLabel}>Avanzar a una etapa permitida</Text>
                  {(activeCase.workflow.configuration.transitions[activeCase.currentStageKey] ?? []).map((stageKey) => (
                    <ActionButton key={stageKey} label={stageLabels.get(stageKey) ?? stageKey} onPress={() => void changeStage(stageKey)} disabled={submitting} />
                  ))}
                  <TextInput multiline onChangeText={setNote} placeholder="Observación o información que necesita el solicitante" style={[styles.input, styles.multiline]} value={note} maxLength={4000} />
                  <ActionButton label="Solicitar información" secondary onPress={() => void requestInformation()} disabled={submitting || note.trim().length < 3} />
                  {(activeCase.workflow.configuration.transitions[activeCase.currentStageKey] ?? []).includes(activeCase.workflow.configuration.finalStageKey) ? (
                    <ActionButton label="Cerrar expediente" danger onPress={() => Alert.alert('Cerrar expediente', '¿Quieres cerrar este expediente?', [
                      { text: 'Cancelar', style: 'cancel' },
                      { text: 'Cerrar', style: 'destructive', onPress: () => void closeCase() },
                    ])} disabled={submitting} />
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function ActionButton({ label, onPress, secondary = false, danger = false, disabled = false }: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondaryButton, danger && styles.dangerButton, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, secondary && styles.secondaryText]}>{label}</Text>
    </Pressable>
  );
}

function statusLabel(status: CaseSummary['status']): string {
  return status === 'needs_information' ? 'Requiere información' : status === 'closed' ? 'Cerrado' : 'En proceso';
}

function eventLabel(type: string): string {
  const labels: Record<string, string> = {
    case_created: 'Solicitud recibida',
    assignment_changed: 'Responsable asignado',
    stage_changed: 'Etapa actualizada',
    information_requested: 'Información solicitada',
    information_provided: 'Respuesta recibida',
    observation_added: 'Observación',
    attachment_added: 'Documento adjuntado',
    case_closed: 'Expediente cerrado',
  };
  return labels[type] ?? 'Movimiento registrado';
}

function formatBytes(value: string): string {
  const bytes = Number(value);
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f5f7fb' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20, gap: 14 },
  topBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  eyebrow: { color: '#174ea6', fontSize: 11, fontWeight: '700', letterSpacing: 1.3, marginBottom: 5 },
  title: { color: '#172033', fontSize: 28, fontWeight: '700', marginBottom: 10 },
  titleSmall: { color: '#172033', fontSize: 22, fontWeight: '700' },
  heading: { color: '#172033', fontSize: 21, fontWeight: '700', marginBottom: 8 },
  headingSmall: { color: '#172033', fontSize: 17, fontWeight: '700', marginTop: 16, marginBottom: 8 },
  subtitle: { color: '#536176', fontSize: 14, lineHeight: 20 },
  smallText: { color: '#69778c', fontSize: 12, marginTop: 4 },
  fieldLabel: { color: '#172033', fontSize: 14, fontWeight: '600', marginTop: 12 },
  input: { backgroundColor: '#ffffff', borderColor: '#cbd4e1', borderRadius: 9, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11 },
  multiline: { minHeight: 90, textAlignVertical: 'top' },
  button: { alignItems: 'center', backgroundColor: '#174ea6', borderRadius: 9, marginTop: 8, padding: 13 },
  buttonText: { color: '#ffffff', fontWeight: '700' },
  secondaryButton: { backgroundColor: '#eef3fb' },
  secondaryText: { color: '#174ea6' },
  dangerButton: { backgroundColor: '#a4262c' },
  disabled: { opacity: 0.55 },
  linkButton: { alignItems: 'center', padding: 12 },
  linkText: { color: '#174ea6', fontWeight: '600' },
  card: { backgroundColor: '#ffffff', borderColor: '#e4e9f1', borderRadius: 15, borderWidth: 1, gap: 11, padding: 17 },
  caseItem: { borderColor: '#e4e9f1', borderRadius: 10, borderWidth: 1, gap: 4, padding: 13 },
  unreadItem: { borderLeftColor: '#174ea6', borderLeftWidth: 4 },
  preferenceRow: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 },
  preferenceText: { flex: 1, paddingRight: 10 },
  caseTitle: { color: '#172033', fontSize: 15, fontWeight: '600' },
  choice: { borderColor: '#e4e9f1', borderRadius: 9, borderWidth: 1, marginTop: 7, padding: 12 },
  choiceSelected: { borderColor: '#174ea6', backgroundColor: '#f1f6ff' },
  message: { color: '#a4262c', fontSize: 14 },
  error: { color: '#a4262c', marginBottom: 6 },
  footer: { color: '#69778c', fontSize: 12, marginTop: 8, textAlign: 'center' },
  status: { alignSelf: 'flex-start', backgroundColor: '#eaf2ff', borderRadius: 20, color: '#174ea6', fontWeight: '700', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5 },
  description: { color: '#263247', fontSize: 15, lineHeight: 22, marginTop: 15 },
  timelineItem: { borderLeftColor: '#d5deeb', borderLeftWidth: 2, marginLeft: 4, paddingBottom: 14, paddingLeft: 12 },
  attachmentButton: { borderColor: '#e4e9f1', borderRadius: 9, borderWidth: 1, marginTop: 6, padding: 11 },
  actionPanel: { borderTopColor: '#e4e9f1', borderTopWidth: 1, marginTop: 15, paddingTop: 5 },
});