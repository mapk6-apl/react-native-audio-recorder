import React, { useEffect, useState, useRef } from 'react';
import { StyleSheet, Text, View, Pressable, Platform, Linking } from 'react-native';
import { Audio,AVPlaybackStatus } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';

export default function HomeScreen() {
  const [permission, setPermission] = useState<Audio.PermissionResponse | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [playing, setPlaying] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const actionInProgress = useRef<boolean>(false);
  const recorderRef = useRef<Audio.Recording | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  // Initial permission check
  useEffect(() => {
    let active = true;

    Audio.getPermissionsAsync()
      .then((result) => {
        if (active) setPermission(result);
      })
      .catch(() => {
        if (active) setError('Could not check microphone access.');
      })
      .finally(() => {
        if (active) setBusy(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Action execution wrapper to prevent race conditions
  const runAction = async (action: () => Promise<void>, failureMessage: string) => {
    if (actionInProgress.current) return;
    actionInProgress.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError(failureMessage);
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  };

  const requestPermission = () =>
    runAction(async () => {
      const res = await Audio.requestPermissionsAsync();
      setPermission(res);
    }, 'Could not request microphone access.');

  const startRecording = () =>
    runAction(async () => {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
        setPlaying(false);
      }
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY
      );
      recorderRef.current = recording;
      setIsRecording(true);
      setRecordingUri(null);
    }, 'Could not start recording.');

  const stopRecording = () =>
    runAction(async () => {
      if (!recorderRef.current) return;
      await recorderRef.current.stopAndUnloadAsync();
      const uri = recorderRef.current.getURI();
      recorderRef.current = null;
      setIsRecording(false);
      if (!uri) throw new Error('Recording URI is unavailable');
      setRecordingUri(uri);
    }, 'Could not finish recording.');

  const playRecording = () =>
    runAction(async () => {
      if (playing && soundRef.current) {
        await soundRef.current.pauseAsync();
        setPlaying(false);
        return;
      }
      if (!recordingUri) return;
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
      });
      const { sound } = await Audio.Sound.createAsync({ uri: recordingUri });
      soundRef.current = sound;
      setPlaying(true);
      await sound.playAsync();
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          setPlaying(false);
        }
      });
    }, 'Could not play the recording.');

  const permissionBlocked = permission?.canAskAgain === false && !permission?.granted;

  return (
    <View style={styles.container}>
      {/* App Header */}
      <View style={styles.header}>
        <Ionicons name="mic-circle" size={48} color="#007AFF" />
        <Text style={styles.title}>Voice Journal</Text>
      </View>

      {/* Permission Section */}
      {!permission?.granted ? (
        <View style={styles.permissionBox}>
          <Ionicons name="alert-circle-outline" size={36} color="#d9534f" />
          <Text style={styles.warningText}>
            {permissionBlocked
              ? 'Microphone access is blocked in device settings.'
              : 'Microphone access is required to record voice notes.'}
          </Text>

          {permissionBlocked && Platform.OS !== 'web' && (
            <Pressable
              style={[styles.button, styles.settingsBtn, busy && styles.disabledBtn]}
              disabled={busy}
              onPress={() => runAction(() => Linking.openSettings(), 'Could not open settings.')}
            >
              <Ionicons name="settings-outline" size={20} color="#fff" style={styles.btnIcon} />
              <Text style={styles.buttonText}>Open Settings</Text>
            </Pressable>
          )}

          <Pressable
            style={[styles.button, styles.primaryBtn, busy && styles.disabledBtn]}
            disabled={busy}
            onPress={
              permissionBlocked
                ? () =>
                    runAction(async () => {
                      setPermission(await Audio.getPermissionsAsync());
                    }, 'Could not check microphone access.')
                : requestPermission
            }
          >
            <Ionicons name="checkmark-circle-outline" size={20} color="#fff" style={styles.btnIcon} />
            <Text style={styles.buttonText}>
              {permissionBlocked ? 'Check Access' : 'Grant Permission'}
            </Text>
          </Pressable>
        </View>
      ) : (
        /* Audio Controls Section */
        <View style={styles.controlsContainer}>
          {/* Record / Stop Button */}
          <Pressable
            style={[
              styles.recordCircleBtn,
              isRecording ? styles.recordingActive : styles.recordingInactive,
              busy && styles.disabledBtn,
            ]}
            disabled={busy}
            onPress={isRecording ? stopRecording : startRecording}
          >
            <Ionicons name={isRecording ? 'square' : 'mic'} size={36} color="#fff" />
          </Pressable>
          <Text style={styles.statusLabel}>
            {isRecording ? 'Recording in progress...' : 'Tap to start recording'}
          </Text>

          {/* Playback Controls */}
          {recordingUri && !isRecording && (
            <View style={styles.playbackCard}>
              <Ionicons name="musical-notes-outline" size={24} color="#007AFF" />
              <Text style={styles.playbackText}>Latest Voice Note</Text>

              <Pressable
                style={[styles.playBtn, busy && styles.disabledBtn]}
                disabled={busy}
                onPress={playRecording}
              >
                <Ionicons name={playing ? 'pause' : 'play'} size={24} color="#fff" />
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Error Feedback */}
      {error ? (
        <View style={styles.errorContainer}>
          <Ionicons name="warning-outline" size={18} color="#d9534f" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8F9FA',
  },
  header: {
    alignItems: 'center',
    marginBottom: 32,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#1C1C1E',
    marginTop: 8,
  },
  permissionBox: {
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 24,
    borderRadius: 16,
    width: '100%',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  warningText: {
    color: '#6C757D',
    fontSize: 14,
    textAlign: 'center',
    marginVertical: 12,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 10,
    marginTop: 10,
    width: '100%',
  },
  primaryBtn: {
    backgroundColor: '#007AFF',
  },
  settingsBtn: {
    backgroundColor: '#6C757D',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  btnIcon: {
    marginRight: 8,
  },
  buttonText: {
    color: '#FFF',
    fontWeight: '600',
    fontSize: 16,
  },
  controlsContainer: {
    alignItems: 'center',
    width: '100%',
  },
  recordCircleBtn: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
  },
  recordingInactive: {
    backgroundColor: '#007AFF',
  },
  recordingActive: {
    backgroundColor: '#FF3B30',
  },
  statusLabel: {
    fontSize: 14,
    color: '#8E8E93',
    marginBottom: 24,
  },
  playbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 16,
    borderRadius: 12,
    width: '100%',
    justifyContent: 'space-between',
    elevation: 2,
  },
  playbackText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 15,
    fontWeight: '500',
    color: '#1C1C1E',
  },
  playBtn: {
    backgroundColor: '#34C759',
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 20,
  },
  errorText: {
    color: '#d9534f',
    marginLeft: 6,
    fontSize: 14,
  },
});
