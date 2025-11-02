import React, { useEffect, useState, useRef, useContext, createContext } from "react";
import axios from "../api/axios";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Alert } from "react-native";
import jwtDecode from "jwt-decode";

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
        if (
          error.response?.status === 401
        ) {
          if (isRefreshing) {
            return Promise.reject(error);
          }
          setIsRefreshing(true);
          originalRequest._retry = true;
          try {
            // call to refresh Refresh token - POST with body (like web app)
            const refreshToken = await AsyncStorage.getItem("refreshToken");
            if (!refreshToken) {
              throw new Error("No refresh token available");
            }
            const response = await axios.post('/auth/refresh-token', {
              refreshToken: refreshToken,
            });
            setIsRefreshing(false);
            // Save new access and refresh tokens
            const newAccessToken = response.data.accessToken;
            const newRefreshToken = response.data.refreshToken;
            await AsyncStorage.setItem("accessToken", newAccessToken);
            await AsyncStorage.setItem("refreshToken", newRefreshToken);
            // Update auth state
            try {
              const decodedUser = jwtDecode(newAccessToken);
              setAuth({ accessToken: newAccessToken, user: decodedUser });
            } catch (e) {
              setAuth({ accessToken: newAccessToken, user: null });
            }
            // Retry failed request
            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return axios(originalRequest);
          } catch (refreshError) {
            setIsRefreshing(false);
            console.log("Request refresh token failed: ", refreshError);
            if (!alertShownRef.current) {
              alertShownRef.current = true;
              Alert.alert(
                "Session Expired",
                "This account is offline too long! Please try to login again.",
                [
                  {
                    text: "OK",
                    onPress: () => {
                      alertShownRef.current = false;
                      // Clear auth state and navigate to login screen
                      setAuth({ accessToken: null, user: null });
                      setIsLoggedIn(false);
                      AsyncStorage.removeItem("accessToken");
                      AsyncStorage.removeItem("refreshToken");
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
    setAuth({ accessToken: null, user: null });
    setIsLoggedIn(false);
    await AsyncStorage.removeItem("accessToken");
    await AsyncStorage.removeItem("refreshToken");
  };

  return (
    <AuthContext.Provider value={{ ...auth, setAuth, logout, isLoggedIn, setIsLoggedIn }}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
