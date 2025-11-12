import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Pedometer } from "expo-sensors";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BarChart, LineChart } from "react-native-chart-kit";
import axios from "../api/axios";
import { useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";

const screenWidth = Dimensions.get("window").width;

export default function StepHistoryScreen() {
  const navigation = useNavigation();
  const [steps, setSteps] = useState(0);
  const [calories, setCalories] = useState(0);
  const [hourData, setHourData] = useState(Array(24).fill(0));
  const [weekData, setWeekData] = useState([]);
  const [weightUser, setWeightUser] = useState(60);

  // Tracking references
  const lastFitnessSteps = useRef(0); 
  const realtimeSteps = useRef(0); 
  const isInitialized = useRef(false);
  
  const todayKey = new Date().toISOString().slice(0, 10);

  const fetchUserWeight = async () => {
    try {
      const res = await axios.get("/calculation/user/list");
      if (res.data && res.data.length > 0) {
        const latest = res.data[res.data.length - 1];
        if (latest && latest.weight) {
          setWeightUser(Number(latest.weight));
        }
      }
    } catch (error) {
      console.log("Không thể lấy cân nặng:", error);
    }
  };

  const saveTodayData = async (additionalSteps, currentHour) => {
    try {
      const key = `day_${todayKey}`;
      const existingData = await AsyncStorage.getItem(key);

      let data = {
        steps: 0,
        calories: 0,
        hourData: Array(24).fill(0),
        lastFitnessSteps: 0, 
      };

      if (existingData) {
        data = JSON.parse(existingData);
        if (!Array.isArray(data.hourData) || data.hourData.length !== 24) {
          data.hourData = Array(24).fill(0);
        }
      }

      data.hourData[currentHour] =
        (data.hourData[currentHour] || 0) + additionalSteps;

      data.steps = data.hourData.reduce((sum, val) => sum + (val || 0), 0);
      data.calories = data.steps * 0.04 * (weightUser / 70);

      await AsyncStorage.setItem(key, JSON.stringify(data));

      setSteps(data.steps);
      setCalories(data.calories);
      setHourData([...data.hourData]);

      await loadWeekData();
    } catch (err) {
      console.log("Lưu dữ liệu thất bại:", err);
    }
  };

  const loadTodayData = async () => {
    try {
      const json = await AsyncStorage.getItem(`day_${todayKey}`);
      if (json) {
        const data = JSON.parse(json);
        const totalSteps = data.steps || 0;
        const totalCalories = data.calories || 0;
        const hours =
          Array.isArray(data.hourData) && data.hourData.length === 24
            ? data.hourData
            : Array(24).fill(0);

        setSteps(totalSteps);
        setCalories(totalCalories);
        setHourData(hours);
        lastFitnessSteps.current = data.lastFitnessSteps || 0;
      } else {
        setSteps(0);
        setCalories(0);
        setHourData(Array(24).fill(0));
        lastFitnessSteps.current = 0;
      }
    } catch (err) {
      console.log("Không thể load dữ liệu hôm nay:", err);
    }
  };

  const loadWeekData = async () => {
    try {
      const today = new Date();
      const data = [];

      for (let i = 6; i >= 0; i--) {
        const date = new Date(today);
        date.setDate(today.getDate() - i);
        const key = `day_${date.toISOString().slice(0, 10)}`;
        const json = await AsyncStorage.getItem(key);
        const d = json ? JSON.parse(json) : { steps: 0 };

        data.push({
          date: date.toISOString().slice(5, 10),
          steps: Number.isFinite(d.steps) ? d.steps : 0,
        });
      }

      setWeekData(data);
    } catch (err) {
      console.log("Không thể load dữ liệu tuần:", err);
    }
  };

  const saveLastFitnessSteps = async (fitnessSteps) => {
    try {
      const key = `day_${todayKey}`;
      const json = await AsyncStorage.getItem(key);
      const data = json ? JSON.parse(json) : {
        steps: 0,
        calories: 0,
        hourData: Array(24).fill(0),
        lastFitnessSteps: 0,
      };
      
      data.lastFitnessSteps = fitnessSteps;
      await AsyncStorage.setItem(key, JSON.stringify(data));
      lastFitnessSteps.current = fitnessSteps;
    } catch (err) {
      console.log("Lỗi lưu lastFitnessSteps:", err);
    }
  };
  const initializePedometer = async () => {
    try {
      const available = await Pedometer.isAvailableAsync();
      if (!available) {
        console.log("Pedometer không khả dụng trên thiết bị này");
        return;
      }
      const hasInitialized = await AsyncStorage.getItem('pedometer_initialized');
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const now = new Date();

      // Lấy tổng step từ Fitness hôm nay
      const result = await Pedometer.getStepCountAsync(startOfDay, now);
      const currentFitnessSteps = result.steps || 0;

      if (!hasInitialized) {
        lastFitnessSteps.current = currentFitnessSteps;
        await saveLastFitnessSteps(currentFitnessSteps);
        await AsyncStorage.setItem('pedometer_initialized', 'true');
        setSteps(0);
        setCalories(0);
        setHourData(Array(24).fill(0));
      } else {
        const delta = currentFitnessSteps - lastFitnessSteps.current;
        
        if (delta > 0) {
          const hour = new Date().getHours();
          await saveTodayData(delta, hour);
        }
        lastFitnessSteps.current = currentFitnessSteps;
        await saveLastFitnessSteps(currentFitnessSteps);
      }

      isInitialized.current = true;
    } catch (error) {
      console.log("Lỗi khởi tạo pedometer:", error);
    }
  };

  useEffect(() => {
    let subscription = null;

    const init = async () => {
      await fetchUserWeight();
      await loadTodayData();
      await loadWeekData();
      await initializePedometer();
      subscription = Pedometer.watchStepCount(async (result) => {
        if (!isInitialized.current) return;
        const newRealtimeSteps = result.steps;
        const delta = newRealtimeSteps - realtimeSteps.current;
        if (delta > 0) {
          realtimeSteps.current = newRealtimeSteps;
          const hour = new Date().getHours();
          await saveTodayData(delta, hour);
        }
      });
    };

    init();

    return () => {
      if (subscription) {
        subscription.remove();
      }
      
      const syncOnClose = async () => {
        try {
          const startOfDay = new Date();
          startOfDay.setHours(0, 0, 0, 0);
          const now = new Date();
          const result = await Pedometer.getStepCountAsync(startOfDay, now);
          await saveLastFitnessSteps(result.steps || 0);
        } catch (e) {
          console.log("Lỗi sync khi đóng app:", e);
        }
      };
      
      syncOnClose();
    };
  }, [weightUser]);

  useEffect(() => {
    realtimeSteps.current = 0;
  }, []);

  const safeHourData = hourData.map((v) =>
    Number.isFinite(v) && v >= 0 ? v : 0
  );
  const safeWeekData = weekData.map((d) =>
    Number.isFinite(d.steps) ? d.steps : 0
  );

  const chartHourData = safeHourData.every((v) => v === 0)
    ? [0, ...safeHourData.slice(0)]
    : safeHourData;
  const chartWeekData = safeWeekData.every((v) => v === 0)
    ? [0, ...safeWeekData.slice(1)]
    : safeWeekData;

  return (
    <ScrollView style={styles.container}>
      <TouchableOpacity
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <Ionicons name="arrow-back" size={24} color="#3ECF8C" />
        <Text style={styles.backText}>Quay lại</Text>
      </TouchableOpacity>

      {/* Hôm nay */}
      <View style={styles.todayCard}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Hôm nay</Text>
          <Text style={styles.value}>👣 {steps.toLocaleString()} bước</Text>
          <Text style={styles.value}>🔥 {calories.toFixed(2)} kcal</Text>
        </View>

        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <BarChart
            data={{
              labels: Array.from({ length: 24 }, (_, i) =>
                i % 4 === 0 ? `${i}h` : ""
              ),
              datasets: [{ data: chartHourData }],
            }}
            width={screenWidth / 1.8}
            height={120}
            fromZero
            withInnerLines={false}
            withHorizontalLabels={false}
            showValuesOnTopOfBars={false}
            chartConfig={{
              backgroundGradientFrom: "#fff",
              backgroundGradientTo: "#fff",
              fillShadowGradient: "#3ECF8C",
              fillShadowGradientOpacity: 0.9,
              color: () => "#3ECF8C",
              labelColor: () => "#aaa",
              barPercentage: 0.25,
              barRadius: 4,
              decimalPlaces: 0,
            }}
            style={{ borderRadius: 12 }}
          />
        </View>
      </View>

      {/* 7 ngày gần nhất */}
      <View style={styles.weekSection}>
        <Text style={styles.title}>7 ngày gần nhất</Text>
        <LineChart
          data={{
            labels: weekData.map((d) => d.date),
            datasets: [{ data: chartWeekData }],
          }}
          width={screenWidth - 40}
          height={220}
          fromZero
          withInnerLines={false}
          withOuterLines={false}
          withDots
          chartConfig={{
            backgroundColor: "#fff",
            backgroundGradientFrom: "#fff",
            backgroundGradientTo: "#fff",
            decimalPlaces: 0,
            color: (opacity = 1) => `rgba(62, 207, 140, ${opacity})`,
            labelColor: () => "#888",
            propsForDots: { r: "4", strokeWidth: "2", stroke: "#3ECF8C" },
          }}
          bezier
          style={{ marginVertical: 10, borderRadius: 16 }}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, backgroundColor: "#F9F9F9" },
  todayCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  title: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#3ECF8C",
    marginBottom: 8,
  },
  value: { fontSize: 16, color: "#333", marginBottom: 4 },
  weekSection: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    marginTop: 20,
  },
  backText: {
    color: "#3ECF8C",
    fontSize: 16,
    marginLeft: 6,
    fontWeight: "600",
  },
});