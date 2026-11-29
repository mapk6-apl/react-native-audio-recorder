import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, Button } from 'react-native';
import { Audio } from 'expo-av';

export default function App() {
  const [permissionResponse, requestPermission] = Audio.usePermissions();

  useEffect(() => {
    // Check permission status when component mounts
    if (!permissionResponse?.granted) {
      requestPermission();
    }
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>🎙️ Voice Journal</Text>

      {!permissionResponse?.granted ? (
        <View style={styles.permissionBox}>
          <Text style={styles.warningText}>
            Microphone access is required to record audio notes.
          </Text>
          <Button title="Grant Permission" onPress={requestPermission} />
        </View>
      ) : (
        <Text style={styles.successText}>
          Microphone permission granted! Ready to record.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  permissionBox: {
    alignItems: 'center',
  },
  warningText: {
    color: '#d9534f',
    marginBottom: 10,
    textAlign: 'center',
  },
  successText: {
    color: '#5cb85c',
    fontSize: 16,
    fontWeight: '600',
  },
});
