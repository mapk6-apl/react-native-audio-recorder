import React, { useEffect, useState, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  FlatList,
  TextInput,
  Alert,
  Platform,
  Linking,
} from 'react-native';
import { Audio, AVPlaybackStatus } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '../store/store';
import {
  addNote,
  deleteNote,
  renameNote,
  VoiceNote,
} from '../store/audioSlice';

export default function HomeScreen() {
  const dispatch = useDispatch();
  const notes = useSelector((state: RootState) => state.audio.notes);

  const [permission, setPermission] = useState<Audio.PermissionResponse | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [activePlayingId, setActivePlayingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const actionInProgress = useRef<boolean>(false);
  const recorderRef = useRef<Audio.Recording | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    let active = true;
    Audio.getPermissionsAsync()
      .then((result) => { if (active) setPermission(result); })
      .catch(() => { if (active) setError('Could not check microphone access.'); })
      .finally(() => { if (active) setBusy(false); });

    return () => {
      active = false;
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  const runAction = async (action: () => Promise<void>, failureMessage: string) => {
    if (actionInProgress.current) return;
    actionInProgress.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      setError(failureMessage);
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  };

  const requestPermission = () => runAction(async () => {
    const res = await Audio.requestPermissionsAsync();
    setPermission(res);
  }, 'Could not request microphone access.');

  const startRecording = () => runAction(async () => {
    if (soundRef.current) {
      await soundRef.current.unloadAsync();
      setActivePlayingId(null);
    }
    await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY
    );
    recorderRef.current = recording;
    setIsRecording(true);
  }, 'Could not start recording.');

  const stopRecording = () => runAction(async () => {
    if (!recorderRef.current) return;
    const status = await recorderRef.current.getStatusAsync();
    await recorderRef.current.stopAndUnloadAsync();
    const uri = recorderRef.current.getURI();
    recorderRef.current = null;
    setIsRecording(false);

    if (!uri) throw new Error('Recording URI is unavailable');

    const durationSeconds = status.isRecorded
      ? Math.round(status.durationMillis / 1000)
      : 0;

    const now = new Date();
    const newNote: VoiceNote = {
      id: Date.now().toString(),
      title: `Voice Note ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
      uri,
      createdAt: now.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }),
      duration: durationSeconds,
    };

    dispatch(addNote(newNote));
  }, 'Could not finish recording.');

  const togglePlayNote = (note: VoiceNote) => runAction(async () => {
    if (activePlayingId === note.id && soundRef.current) {
      await soundRef.current.pauseAsync();
      setActivePlayingId(null);
      return;
    }

    if (soundRef.current) {
      await soundRef.current.unloadAsync();
      soundRef.current = null;
    }

    await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });
    const { sound } = await Audio.Sound.createAsync({ uri: note.uri });
    soundRef.current = sound;
    setActivePlayingId(note.id);

    sound.setOnPlaybackStatusUpdate((status: AVPlaybackStatus) => {
      if (status.isLoaded && status.didJustFinish) {
        setActivePlayingId(null);
      }
    });

    await sound.playAsync();
  }, 'Could not play audio note.');

  const handleDeleteNote = (id: string) => {
    Alert.alert('Delete Note', 'Are you sure you want to delete this voice note?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (activePlayingId === id && soundRef.current) {
            soundRef.current.stopAsync();
            setActivePlayingId(null);
          }
          dispatch(deleteNote(id));
        },
      },
    ]);
  };

  const startEditing = (note: VoiceNote) => {
    setEditingId(note.id);
    setEditingTitle(note.title);
  };

  const saveRename = (id: string) => {
    if (editingTitle.trim()) {
      dispatch(renameNote({ id, newTitle: editingTitle.trim() }));
    }
    setEditingId(null);
  };

  const filteredNotes = notes.filter((note) =>
    note.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const permissionBlocked = permission?.canAskAgain === false && !permission?.granted;

  const formatDuration = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins}:${remainingSecs < 10 ? '0' : ''}${remainingSecs}`;
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="mic-circle" size={42} color="#007AFF" />
        <Text style={styles.title}>Voice Journal</Text>
      </View>

      {!permission?.granted ? (
        <View style={styles.permissionBox}>
          <Ionicons name="alert-circle-outline" size={36} color="#d9534f" />
          <Text style={styles.warningText}>
            {permissionBlocked
              ? 'Microphone access is blocked in settings.'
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
            onPress={permissionBlocked
              ? () => runAction(async () => {
                  setPermission(await Audio.getPermissionsAsync());
                }, 'Could not check access.')
              : requestPermission}
          >
            <Ionicons name="checkmark-circle-outline" size={20} color="#fff" style={styles.btnIcon} />
            <Text style={styles.buttonText}>
              {permissionBlocked ? 'Check Access' : 'Grant Permission'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.recordingSection}>
            <Pressable
              style={[
                styles.recordCircleBtn,
                isRecording ? styles.recordingActive : styles.recordingInactive,
                busy && styles.disabledBtn,
              ]}
              disabled={busy}
              onPress={isRecording ? stopRecording : startRecording}
            >
              <Ionicons name={isRecording ? 'square' : 'mic'} size={32} color="#fff" />
            </Pressable>
            <Text style={styles.statusLabel}>
              {isRecording ? 'Recording in progress...' : 'Tap microphone to record'}
            </Text>
          </View>

          <View style={styles.searchBarContainer}>
            <Ionicons name="search-outline" size={18} color="#8E8E93" style={styles.searchIcon} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search voice notes by title..."
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholderTextColor="#8E8E93"
            />
            {searchQuery ? (
              <Pressable onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={18} color="#8E8E93" />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={filteredNotes}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContainer}
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Ionicons name="journal-outline" size={48} color="#C7C7CC" />
                <Text style={styles.emptyText}>
                  {searchQuery ? 'No matching voice notes found.' : 'No voice notes yet. Start recording!'}
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isPlaying = activePlayingId === item.id;
              const isEditing = editingId === item.id;

              return (
                <View style={styles.noteCard}>
                  <Pressable
                    style={[styles.playCircle, isPlaying && styles.playCircleActive]}
                    disabled={busy}
                    onPress={() => togglePlayNote(item)}
                  >
                    <Ionicons name={isPlaying ? 'pause' : 'play'} size={20} color="#fff" />
                  </Pressable>

                  <View style={styles.noteInfo}>
                    {isEditing ? (
                      <View style={styles.editRow}>
                        <TextInput
                          style={styles.editInput}
                          value={editingTitle}
                          onChangeText={setEditingTitle}
                          autoFocus
                          onSubmitEditing={() => saveRename(item.id)}
                        />
                        <Pressable onPress={() => saveRename(item.id)} style={styles.saveIconBtn}>
                          <Ionicons name="checkmark-sharp" size={20} color="#34C759" />
                        </Pressable>
                      </View>
                    ) : (
                      <Text style={styles.noteTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                    )}

                    <View style={styles.metadataRow}>
                      <Text style={styles.metadataText}>{item.createdAt}</Text>
                      <Text style={styles.dotSeparator}>•</Text>
                      <Text style={styles.metadataText}>{formatDuration(item.duration)}</Text>
                    </View>
                  </View>

                  <View style={styles.actionRow}>
                    <Pressable
                      style={styles.actionIconBtn}
                      onPress={() => startEditing(item)}
                    >
                      <Ionicons name="pencil-outline" size={18} color="#007AFF" />
                    </Pressable>
                    <Pressable
                      style={styles.actionIconBtn}
                      onPress={() => handleDeleteNote(item.id)}
                    >
                      <Ionicons name="trash-outline" size={18} color="#FF3B30" />
                    </Pressable>
                  </View>
                </View>
              );
            }}
          />
        </>
      )}

      {error ? (
        <View style={styles.errorContainer}>
          <Ionicons name="warning-outline" size={16} color="#d9534f" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F2F2F7',
    paddingTop: 48,
    paddingHorizontal: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1C1C1E',
    marginLeft: 8,
  },
  permissionBox: {
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 24,
    borderRadius: 16,
    marginTop: 40,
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
  recordingSection: {
    alignItems: 'center',
    marginBottom: 16,
  },
  recordCircleBtn: {
    width: 70,
    height: 70,
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  recordingInactive: {
    backgroundColor: '#007AFF',
  },
  recordingActive: {
    backgroundColor: '#FF3B30',
  },
  statusLabel: {
    fontSize: 13,
    color: '#8E8E93',
    marginTop: 8,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E5E5EA',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 12,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#1C1C1E',
  },
  listContainer: {
    paddingBottom: 24,
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  playCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playCircleActive: {
    backgroundColor: '#FF9500',
  },
  noteInfo: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  editInput: {
    flex: 1,
    fontSize: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#007AFF',
    paddingVertical: 2,
    color: '#1C1C1E',
  },
  saveIconBtn: {
    padding: 4,
    marginLeft: 6,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  metadataText: {
    fontSize: 12,
    color: '#8E8E93',
  },
  dotSeparator: {
    fontSize: 12,
    color: '#8E8E93',
    marginHorizontal: 4,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionIconBtn: {
    padding: 6,
    marginLeft: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 40,
  },
  emptyText: {
    color: '#8E8E93',
    fontSize: 14,
    marginTop: 8,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  errorText: {
    color: '#d9534f',
    marginLeft: 6,
    fontSize: 13,
  },
});