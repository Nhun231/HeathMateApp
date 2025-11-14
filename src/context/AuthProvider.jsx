import React, { useEffect, useState, useRef, useContext, createContext } from "react";
import axios from "../api/axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert } from "react-native";
import jwtDecode from "jwt-decode";
import axios1 from "axios";
import * as Notifications from 'expo-notifications';

const AuthContext = createContext(undefined);

export const useAuth = () => {
  const authContext = useContext(AuthContext);
  if (!authContext) {
    throw new Error("useAuth must be used within a AuthProvider");
  }
  return authContext;
};

const AuthProvider = ({ children, initialAuth = null }) => {
  const [auth, setAuth] = useState(initialAuth || { accessToken: null, user: null });
  const [isLoggedIn, setIsLoggedIn] = useState(!!(initialAuth && initialAuth.accessToken));
  const [isRefreshing, setIsRefreshing] = useState(false);
  const alertShownRef = useRef(false);

  // Global variable cho Expo Token hiện tại
  const [currentExpoPushToken, setCurrentExpoPushToken] = useState(null);

  const BASE_URL = "http://192.168.1.5:9999/v1"; //đổi sang dùng url deploy

  const checkAndSyncExpoToken = async (accessToken) => {
    try {
      if (!accessToken) return;

      // Xin quyền và lấy token hiện tại từ thiết bị
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") {
        console.log("❌ Notification permission not granted");
        return;
      }

      const token = (await Notifications.getExpoPushTokenAsync()).data;
      console.log("📱 Expo Token hiện tại:", token);
      setCurrentExpoPushToken(token);

      // Lấy token đang lưu trên server
      const fullUrl = `${BASE_URL}/water-reminder/reminder-schedule`;
      const res = await axios1.get(fullUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const savedToken = res.data?.expoPushToken;
      console.log("💾 Token lưu trên server:", savedToken);

      // Nếu khác nhau → cập nhật
      if (token && token !== savedToken) {
        console.log("⚠️ Token khác nhau, tiến hành cập nhật...");
        await axios.patch(
          `${BASE_URL}/water-reminder/update-token`,
          { expoPushToken: token },
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        console.log("Expo Token đã được đồng bộ với server");
      } else {
        console.log("Token trùng khớp, không cần cập nhật");
      }
    } catch (err) {
      console.log("Lỗi khi đồng bộ Expo Token:", err.message);
    }
  };

  // Set token from AsyncStorage on mount (only if no initial auth provided)
  useEffect(() => {
    if (!initialAuth) {
      const loadToken = async () => {
        const storedToken = await AsyncStorage.getItem("accessToken");
        if (storedToken) {
          try {
            const decodedUser = jwtDecode(storedToken);
            setAuth({ accessToken: storedToken, user: decodedUser });
            setIsLoggedIn(true);
            await checkAndSyncExpoToken(storedToken);
          } catch (e) {
            console.log("Invalid stored token", e);
            await AsyncStorage.removeItem("accessToken");
            setIsLoggedIn(false);
          }
        } else {
          setIsLoggedIn(false);
        }
      };
      loadToken();
    }
  }, [initialAuth]);

  // Attach token to every request
  useEffect(() => {
    const authInterceptor = axios.interceptors.request.use(async (config) => {
      const accessToken = await AsyncStorage.getItem("accessToken");
      if (accessToken) {
        config.headers.Authorization = `Bearer ${accessToken}`;
      }
      return config;
    });
    return () => {
      axios.interceptors.request.eject(authInterceptor);
    };
  }, [auth]);

  // Refresh token logic
  useEffect(() => {
    const refreshInterceptor = axios.interceptors.response.use(
      (response) => response,
      async (error) => {
        const originalRequest = error.config;
        if (originalRequest._retry) {
          return Promise.reject(error);
        }
        if (error.response?.status === 401) {
          if (isRefreshing) return Promise.reject(error);
          setIsRefreshing(true);
          originalRequest._retry = true;
          try {
            const refreshToken = await AsyncStorage.getItem("refreshToken");
            if (!refreshToken) throw new Error("No refresh token available");
            const response = await axios.post('/auth/refresh-token', { refreshToken });
            setIsRefreshing(false);

            const newAccessToken = response.data.accessToken;
            const newRefreshToken = response.data.refreshToken;
            await AsyncStorage.setItem("accessToken", newAccessToken);
            await AsyncStorage.setItem("refreshToken", newRefreshToken);

            try {
              const decodedUser = jwtDecode(newAccessToken);
              setAuth({ accessToken: newAccessToken, user: decodedUser });
            } catch {
              setAuth({ accessToken: newAccessToken, user: null });
            }

            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return axios(originalRequest);
          } catch (refreshError) {
            setIsRefreshing(false);
            console.log("Request refresh token failed: ", refreshError);
            if (!alertShownRef.current) {
              alertShownRef.current = true;
              Alert.alert(
                "Phiên đã hết hạn!",
                "Tài khoản này đã offline quá lâu! Vui lòng đăng nhập lại.",
                [
                  {
                    text: "OK",
                    onPress: async () => {
                      alertShownRef.current = false;
                      setAuth({ accessToken: null, user: null });
                      setIsLoggedIn(false);
                      await AsyncStorage.removeItem("accessToken");
                      await AsyncStorage.removeItem("refreshToken");
                    },
                  },
                ]
              );
            }
            return Promise.reject(refreshError);
          }
        }
        return Promise.reject(error);
      }
    );
    return () => {
      axios.interceptors.response.eject(refreshInterceptor);
    };
  }, [isRefreshing]);

  const logout = async () => {
    try {
      const token = currentExpoPushToken;
      const accessToken = await AsyncStorage.getItem("accessToken");
      // Chỉ xóa token trên server nếu token hiện tại trùng với token server
      if (token && accessToken) {
        await axios1.patch(
          `${BASE_URL}/water-reminder/clear-token`,
          { expoPushToken: token },
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
        console.log("Expo Token cleared on server for current device");
      }
    } catch (err) {
      console.log("Failed to clear Expo Token on logout:", err.message);
    }

    // Clear local state
    setAuth({ accessToken: null, user: null });
    setIsLoggedIn(false);
    setCurrentExpoPushToken(null);
    await AsyncStorage.removeItem("accessToken");
    await AsyncStorage.removeItem("refreshToken");
  };

  return (
    <AuthContext.Provider value={{
      ...auth,
      setAuth,
      logout,
      isLoggedIn,
      setIsLoggedIn,
      currentExpoPushToken,
      setCurrentExpoPushToken
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
