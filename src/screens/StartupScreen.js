import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import axios from '../api/axios';
import { useAuth } from '../context/AuthProvider';

export default function StartupScreen({ navigation }) {
  const { logout } = useAuth();

  useEffect(() => {
    const checkCalculateData = async () => {
      try {
        const res = await axios.get('/calculation/user/latest');
        if (res.data?.tdee) {
          navigation.replace('Main');
        } else {
          navigation.replace('InitialCalculateScreen');
        }
      } catch (error) {
        if (error.response && error.response.status === 401) {
          try {
            await logout();
          } catch (e) {
            console.log("Logout failed:", e);
          }
          navigation.replace('Login');
        } else {
          navigation.replace('InitialCalculateScreen');
        }
      } 
    };

    checkCalculateData();
  }, [navigation, logout]);

  return (
    <View style={styles.loadingContainer}>
      <ActivityIndicator size="large" color="#3ECF8C" />
      <Text style={styles.loadingText}>Đang kiểm tra dữ liệu cá nhân...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 16, fontSize: 16, color: '#666' },
});
