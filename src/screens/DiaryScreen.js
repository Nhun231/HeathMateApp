import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, ActivityIndicator, StyleSheet, StatusBar,
  ScrollView, TouchableOpacity, Modal, Dimensions,
  TextInput, Alert, SafeAreaView, TouchableWithoutFeedback
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Calendar } from 'react-native-calendars';
import CircularTracker from '../components/CircularTracker';
import WaterGlassIcon from '../icons/WaterGlassIcon';
import CalendarIcon from '../icons/CalendarIcon';
import MealHistory from '../components/MealHistory';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from '../api/axios';
import { useFocusEffect } from '@react-navigation/native';

const { width } = Dimensions.get('window');
const WATER_GLASS_DEFAULT_VOLUME = 250;
const QUICK_ADD_AMOUNTS = [50, 100, 150, 200];

const getCurrentDateGMT7 = () => {
  const now = new Date();
  const gmt7Time = new Date(now.getTime() + (7 * 60 * 60 * 1000));
  const year = gmt7Time.getUTCFullYear();
  const month = String(gmt7Time.getUTCMonth() + 1).padStart(2, '0');
  const day = String(gmt7Time.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function HealthTrackingScreen() {
  const [apiUserId, setApiUserId] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selectedDate, setSelectedDate] = useState(getCurrentDateGMT7());
  const [dailyCaloriesTarget, setDailyCaloriesTarget] = useState(0);
  const [caloriesConsumed, setCaloriesConsumed] = useState(0);
  const [macrosConsumed, setMacrosConsumed] = useState({ carbs: 0, protein: 0, fat: 0, fiber: 0 });
  const [targetMacros, setTargetMacros] = useState({ carbs: 0, protein: 0, fat: 0, fiber: 0 });

  const [waterData, setWaterData] = useState({ consumed: 0, target: 2000, history: [] });
  const [isLoadingWater, setIsLoadingWater] = useState(false);

  const [isCalendarVisible, setIsCalendarVisible] = useState(false);
  const [isWaterModalVisible, setIsWaterModalVisible] = useState(false);
  const [currentGlassIndex, setCurrentGlassIndex] = useState(null);
  const [inputWaterAmount, setInputWaterAmount] = useState('');

  // Get User ID from token
  useEffect(() => {
    const getUserId = async () => {
      try {
        const token = await AsyncStorage.getItem('accessToken');
        if (token) {
          const decodedToken = JSON.parse(atob(token.split('.')[1]));
          setApiUserId(decodedToken.userId);
        }
      } catch (error) {
        console.log('Error decoding token:', error);
      }
    };
    getUserId();
  }, []);

  const fetchMealsAndCalculateTotals = async () => {
    setLoading(true);
    try {
      if (!apiUserId || !selectedDate) return;

      // Initialize totals
      let totalCalories = 0, totalProtein = 0, totalFat = 0, totalCarbs = 0, totalFiber = 0;

      try {
        const isoDate = new Date(selectedDate).toISOString();
        const mealsResponse = await axios.get('/meals', { params: { date: isoDate } });
        if (mealsResponse.status === 200 && Array.isArray(mealsResponse.data)) {
          mealsResponse.data.forEach(meal => {
            totalCalories += meal.calories || 0;
            totalProtein += meal.protein || 0;
            totalFat += meal.fat || 0;
            totalCarbs += meal.carbs || 0;
            totalFiber += meal.fiber || 0;
          });
        }
      } catch (mealError) {
        console.log('Error fetching meals:', mealError.message);
      }

      setCaloriesConsumed(totalCalories);
      setMacrosConsumed({
        carbs: totalCarbs,
        protein: totalProtein,
        fat: totalFat,
        fiber: totalFiber
      });

      try {
        const targetResponse = await axios.get('/calculation/user/latest');
        if (targetResponse.status === 200 && targetResponse.data) {
          const data = targetResponse.data;
          setTargetMacros({
            carbs: data.carbs || 0,
            protein: data.protein || 0,
            fat: data.fat || 0,
            fiber: data.fiber || 0
          });
          if (data.tdee) setDailyCaloriesTarget(data.tdee);
        }
      } catch (targetError) {
        console.log('Error fetching target macros:', targetError.message);
      }

      try {
        const dietPlanRes = await axios.get('/diet-plan/by-date', { params: { date: new Date(selectedDate).toISOString() } });
        if (dietPlanRes.status === 200 && dietPlanRes.data?.dailyCalories) {
          setDailyCaloriesTarget(dietPlanRes.data.dailyCalories);
        }
      } catch (dietError) { }

    } catch (error) {
      console.log('Error in fetchMealsAndCalculateTotals:', error.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchWaterData = async () => {
    setIsLoadingWater(true);
    try {
      const todayString = getCurrentDateGMT7();
      const res = await axios.get('/water', { params: { date: selectedDate } });
      setWaterData(res.data);
    } catch (error) {
      console.log('Error fetching water data:', error.message);
      setWaterData({ consumed: 0, target: 2000, history: [] });
    } finally {
      setIsLoadingWater(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      if (apiUserId && selectedDate) {
        fetchMealsAndCalculateTotals();
        fetchWaterData();
      }
    }, [apiUserId, selectedDate])
  );

  useEffect(() => {
    if (apiUserId && selectedDate) {
      fetchMealsAndCalculateTotals();
      fetchWaterData();
    }
  }, [apiUserId, selectedDate]);

  const getDateLabel = () => {
    const today = new Date();
    const selected = new Date(selectedDate);
    const diffInDays = Math.floor((selected.setHours(0,0,0,0) - today.setHours(0,0,0,0))/(1000*60*60*24));
    if(diffInDays===0) return 'Hôm nay';
    if(diffInDays===-1) return 'Hôm qua';
    if(diffInDays===1) return 'Ngày mai';
    if(diffInDays<0) return `${Math.abs(diffInDays)} ngày trước`;
    return `${diffInDays} ngày tới`;
  };

  const renderWaterGlasses = () => {
  const glassesPerRow = 5;

  const filledGlasses = [...waterData.history].reverse();

  const totalGlasses =
    Math.ceil(filledGlasses.length / glassesPerRow) * glassesPerRow + glassesPerRow;

  const emptyGlassesCount = totalGlasses - filledGlasses.length;

  const allGlasses = [...filledGlasses, ...Array(emptyGlassesCount).fill(null)];

  return allGlasses.map((glassHistory, index) => (
    <View key={index} style={{ margin: 5, alignItems: 'center' }}>
      <TouchableOpacity
        style={styles.waterGlass} 
        onPress={() => {
          const originalIndex =
            glassHistory != null
              ? waterData.history.length - 1 - index
              : null;

          setCurrentGlassIndex(originalIndex ?? index);
          setInputWaterAmount(glassHistory?.amount?.toString() || '');
          setIsWaterModalVisible(true);
        }}
      >
        <WaterGlassIcon filled={!!glassHistory} />
      </TouchableOpacity>
      {glassHistory && (
        <>
          <Text
            style={{
              fontSize: 12,
              marginTop: 4,
              color: '#00796B',
              fontWeight: '600',
              textAlign: 'center',
            }}
          >
            {glassHistory.amount} ml
          </Text>
          <Text
            style={{
              fontSize: 10,
              marginTop: 2,
              color: '#555',
              textAlign: 'center',
            }}
          >
            {glassHistory.time}
          </Text>
        </>
      )}
    </View>
  ));
};



  if (loading || !apiUserId) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#0000ff" />
      </View>
    );
  }

  const caloriesRemaining = Math.max(0, dailyCaloriesTarget - caloriesConsumed);

  return (
    <ScrollView style={styles.scrollViewContent}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#3ECF8C' }}>
        <View style={styles.container}>
          <StatusBar barStyle="light-content" backgroundColor="#3ECF8C" />

          <LinearGradient colors={['#3ECF8C', '#3ECF8C']} style={styles.header}>
            <View style={styles.titleSection}>
              <View style={styles.titleRow}>
                <Text style={styles.titleText}>{getDateLabel()}</Text>
                <View style={styles.dateNavigation}>
                  <TouchableOpacity
                    onPress={() => {
                      const prev = new Date(selectedDate);
                      prev.setDate(prev.getDate() - 1);
                      setSelectedDate(prev.toISOString().split('T')[0]);
                    }}
                  >
                    <Text style={styles.navArrow}>‹</Text>
                  </TouchableOpacity>

                  <View style={styles.dateContainer}>
                    <TouchableOpacity onPress={() => setIsCalendarVisible(true)}>
                      <CalendarIcon size={20} color="white" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => setSelectedDate(getCurrentDateGMT7())}>
                      <Text style={styles.dateText}>
                        {new Date(selectedDate).getDate()} thg {new Date(selectedDate).getMonth() + 1}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    onPress={() => {
                      const next = new Date(selectedDate);
                      next.setDate(next.getDate() + 1);
                      setSelectedDate(next.toISOString().split('T')[0]);
                    }}
                  >
                    <Text style={styles.navArrow}>›</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <View style={styles.progressSection}>
              <View style={styles.sideInfo}>
                <Text style={styles.sideNumber}>{caloriesRemaining.toFixed(0)}</Text>
                <Text style={styles.sideLabel}>cần nạp</Text>
              </View>
              <View style={styles.circularProgress}>
                <CircularTracker
                  currentValue={caloriesConsumed}
                  targetValue={dailyCaloriesTarget}
                  size={160}
                />
                <Text style={styles.caloriesRemainingText}>
                  {caloriesConsumed.toFixed(0)} đã nạp
                </Text>
              </View>
            </View>

            <View style={styles.nutritionStats}>
              <View style={styles.nutritionItem}>
                <Text style={styles.nutritionLabel}>Tinh bột</Text>
                <Text style={styles.nutritionValue}>
                  {macrosConsumed.carbs.toFixed(0)}/{targetMacros.carbs.toFixed(0)}
                </Text>
              </View>
              <View style={styles.nutritionItem}>
                <Text style={styles.nutritionLabel}>Chất đạm</Text>
                <Text style={styles.nutritionValue}>
                  {macrosConsumed.protein.toFixed(0)}/{targetMacros.protein.toFixed(0)}
                </Text>
              </View>
              <View style={styles.nutritionItem}>
                <Text style={styles.nutritionLabel}>Chất béo</Text>
                <Text style={styles.nutritionValue}>
                  {macrosConsumed.fat.toFixed(0)}/{targetMacros.fat.toFixed(0)}
                </Text>
              </View>
              <View style={styles.nutritionItem}>
                <Text style={styles.nutritionLabel}>Chất xơ</Text>
                <Text style={styles.nutritionValue}>
                  {macrosConsumed.fiber.toFixed(0)}/{targetMacros.fiber.toFixed(0)}
                </Text>
              </View>
            </View>
          </LinearGradient>

          <View style={styles.waterSection}>
            <View style={styles.waterHeader}>
              <Text style={styles.waterTitle}>Bạn đã uống bao nhiêu nước?</Text>
              <Text style={styles.waterAmount}>{waterData.consumed}/{waterData.target} ml</Text>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {renderWaterGlasses()}
            </View>
          </View>

          <MealHistory selectedDate={selectedDate} />

          {/* Calendar Modal */}
          <Modal
            animationType="slide"
            transparent={true}
            visible={isCalendarVisible}
            onRequestClose={() => setIsCalendarVisible(false)}
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <TouchableOpacity onPress={() => setIsCalendarVisible(false)} style={{ alignSelf: 'flex-end', marginBottom: 10 }}>
                  <Text style={{ fontSize: 16, color: '#3ECF8C' }}>Đóng</Text>
                </TouchableOpacity>
                <Calendar
                  current={selectedDate}
                  onDayPress={(day) => {
                    setSelectedDate(day.dateString);
                    setIsCalendarVisible(false);
                  }}
                  markedDates={{
                    [selectedDate]: { selected: true, selectedColor: '#3ECF8C' },
                  }}
                  theme={{
                    selectedDayBackgroundColor: '#3ECF8C',
                    todayTextColor: '#3ECF8C',
                    arrowColor: '#3ECF8C',
                  }}
                />
              </View>
            </View>
          </Modal>

          {/* Water Input Modal */}
          <Modal
            transparent={true}
            animationType="slide"
            visible={isWaterModalVisible}
            onRequestClose={() => setIsWaterModalVisible(false)}
          >
            <TouchableWithoutFeedback onPress={() => setIsWaterModalVisible(false)}>
              <View style={styles.modalOverlay}>
                <View style={styles.waterGoalModalContent}>
                  <Text style={styles.waterGoalModalTitle}>Nhập lượng nước (ml)</Text>
                  <TextInput
                    style={styles.waterGoalInput}
                    keyboardType="numeric"
                    value={inputWaterAmount}
                    onChangeText={setInputWaterAmount}
                    placeholder="0"
                  />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginBottom: 20 }}>
                    {QUICK_ADD_AMOUNTS.map((amt) => (
                      <TouchableOpacity
                        key={amt}
                        style={[styles.waterGoalButtonSave, { backgroundColor: '#A0E7E5', flex: 1, marginHorizontal: 3 }]}
                        onPress={() => setInputWaterAmount((parseInt(inputWaterAmount || 0) + amt).toString())}
                      >
                        <Text style={{ fontWeight: 'bold' }}>+{amt} ml</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <TouchableOpacity
                    style={styles.waterGoalButtonSave}
                    onPress={async () => {
                      const amount = parseInt(inputWaterAmount);
                      if (!amount || amount <= 0) return;
                      const todayString = getCurrentDateGMT7();
                      if (selectedDate!=todayString) {
                        Alert.alert('Lỗi khi thêm nước', 'Bạn chỉ được thêm nước cho hôm nay.');
                        return;
                      }
                      try {
                        const res = await axios.post('/water', { amount });
                        setWaterData(res.data);
                        setIsWaterModalVisible(false);
                      } catch (error) {
                        console.log('Error saving water:', error);
                      }
                    }}
                  >
                    <Text style={styles.waterGoalButtonTextSave}>Lưu</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.waterGoalButtonCancel}
                    onPress={() => setIsWaterModalVisible(false)}
                  >
                    <Text style={styles.waterGoalButtonTextCancel}>Hủy</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </Modal>
        </View>
      </SafeAreaView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollViewContent: { flex: 1, backgroundColor: '#F2F2F2' },
  container: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingBottom: 20 },
  titleSection: { paddingTop: 20, paddingHorizontal: 20 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleText: { fontSize: 22, fontWeight: 'bold', color: 'white' },
  dateNavigation: { flexDirection: 'row', alignItems: 'center' },
  navArrow: { color: 'white', fontSize: 22, marginHorizontal: 10 },
  dateContainer: { flexDirection: 'row', alignItems: 'center' },
  dateText: { color: 'white', fontSize: 16, marginLeft: 5 },
  progressSection: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 20 },
  sideInfo: { alignItems: 'center' },
  sideNumber: { color: 'white', fontSize: 24, fontWeight: 'bold' },
  sideLabel: { color: 'white', fontSize: 14 },
  circularProgress: { alignItems: 'center' },
  caloriesRemainingText: { marginTop: 10, color: 'white', fontSize: 14 },
  nutritionStats: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 20 },
  nutritionItem: { alignItems: 'center' },
  nutritionLabel: { color: 'white', fontSize: 12 },
  nutritionValue: { color: 'white', fontSize: 14, fontWeight: 'bold' },
  waterSection: { padding: 20, backgroundColor: 'white', marginTop: 10, alignSelf: "center" },
  waterHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  waterTitle: { fontSize: 16, fontWeight: 'bold', color: '#3ECF8C', width: 220, alignSelf: "center"  },
  waterAmount: { fontSize: 14, color: '#3ECF8C' },
  waterGlass: { width: 45, height: 50, alignItems: 'center', justifyContent: 'center', position: 'relative', },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: 'white', padding: 20, borderRadius: 10, width: width - 40 },
  waterGoalModalContent: { backgroundColor: 'white', padding: 20, borderRadius: 10, width: width - 40, alignItems: 'center' },
  waterGoalModalTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 10 },
  waterGoalInput: { borderWidth: 1, borderColor: '#ccc', borderRadius: 5, width: '100%', padding: 10, fontSize: 16, textAlign: 'center', marginBottom: 10 },
  waterGoalButtonSave: { backgroundColor: '#3ECF8C', paddingVertical: 10, width: '100%', borderRadius: 5, alignItems: 'center', marginBottom: 10 },
  waterGoalButtonTextSave: { color: 'white', fontWeight: 'bold' },
  waterGoalButtonCancel: { backgroundColor: '#F2F2F2', paddingVertical: 10, width: '100%', borderRadius: 5, alignItems: 'center' },
  waterGoalButtonTextCancel: { color: '#555', fontWeight: 'bold' },
});
