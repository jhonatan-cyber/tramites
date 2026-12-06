import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3001';
const TOKEN_KEY = 'tramites_access_token';

interface Identity {
  id: string;
  email: string;
  roles: string[];
  permissions: string[];
}

interface LoginResponse {
  accessToken: string;
}

export default function App() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [identity, setIdentity] = useState<Identity | null>(null);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    void SecureStore.getItemAsync(TOKEN_KEY)
      .then(async (token) => {
        if (!token) return;
        const response = await fetch(`${API_URL}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) {
          await SecureStore.deleteItemAsync(TOKEN_KEY);
          return;
        }
        const profile = (await response.json()) as Identity;
        if (active) setIdentity(profile);
      })
      .catch(() => {
        if (active) setMessage('No se pudo conectar con el servicio.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function login(): Promise<void> {
    setSubmitting(true);
    setMessage('');
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!response.ok) throw new Error(response.status === 401 ? 'Correo o contraseña incorrectos.' : 'No se pudo iniciar sesión.');
      const session = (await response.json()) as LoginResponse;
      await SecureStore.setItemAsync(TOKEN_KEY, session.accessToken);
      const profile = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      if (!profile.ok) throw new Error('No se pudo cargar el perfil.');
      setIdentity((await profile.json()) as Identity);
      setPassword('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo conectar con el servicio.');
    } finally {
      setSubmitting(false);
    }
  }

  async function logout(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    setIdentity(null);
  }

  const sections = identity?.roles.includes('administrator')
    ? ['Administración', 'Expedientes', 'Informes']
    : identity?.roles.includes('operator')
      ? ['Bandeja de expedientes', 'Informes']
      : ['Mis solicitudes', 'Iniciar un trámite'];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>PORTAL DE TRÁMITES</Text>
        <Text style={styles.title}>Gestión y seguimiento</Text>
        {loading ? <ActivityIndicator accessibilityLabel="Cargando" /> : null}
        {!loading && !identity ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Iniciar sesión</Text>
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
              autoComplete="current-password"
              onChangeText={setPassword}
              placeholder="Contraseña"
              secureTextEntry
              style={styles.input}
              value={password}
            />
            {message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null}
            <Pressable disabled={submitting || !email || !password} onPress={() => void login()} style={styles.button}>
              <Text style={styles.buttonText}>{submitting ? 'Ingresando…' : 'Continuar'}</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && identity ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Hola, {identity.email}</Text>
            <Text style={styles.subtitle}>Accesos de acuerdo con tu perfil</Text>
            {sections?.map((section) => (
              <View key={section} style={styles.menuItem}>
                <Text style={styles.menuTitle}>{section}</Text>
                <Text style={styles.subtitle}>Disponible al completar los módulos de trámites.</Text>
              </View>
            ))}
            <Pressable onPress={() => void logout()} style={[styles.button, styles.secondaryButton]}>
              <Text style={styles.secondaryButtonText}>Cerrar sesión</Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={styles.footer}>Acceso protegido · Entidad</Text>
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f5f7fb' },
  container: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 16 },
  eyebrow: { color: '#174ea6', fontSize: 12, fontWeight: '700', letterSpacing: 1.5 },
  title: { color: '#172033', fontSize: 30, fontWeight: '700', marginBottom: 8 },
  card: { backgroundColor: '#ffffff', borderColor: '#e4e9f1', borderRadius: 16, borderWidth: 1, padding: 20, gap: 14 },
  heading: { color: '#172033', fontSize: 22, fontWeight: '700' },
  subtitle: { color: '#536176', fontSize: 14, lineHeight: 20 },
  input: { borderColor: '#cbd4e1', borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 11 },
  error: { color: '#a4262c' },
  button: { alignItems: 'center', backgroundColor: '#174ea6', borderRadius: 8, padding: 13 },
  buttonText: { color: '#ffffff', fontWeight: '700' },
  secondaryButton: { backgroundColor: '#eef3fb', marginTop: 8 },
  secondaryButtonText: { color: '#174ea6', fontWeight: '700' },
  menuItem: { borderColor: '#e4e9f1', borderRadius: 10, borderWidth: 1, gap: 5, padding: 14 },
  menuTitle: { color: '#172033', fontSize: 16, fontWeight: '600' },
  footer: { color: '#69778c', fontSize: 12, textAlign: 'center' },
});