import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, TouchableOpacity, Alert } from 'react-native';
import axios from '../api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const MealHistory = ({ selectedDate }) => {
  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const mealTypeTranslations = {
    'breakfast': 'Bữa sáng',
    'lunch': 'Bữa trưa',
    'dinner': 'Bữa tối',
    'snack': 'Bữa phụ',
  };

  const getMealsByDate = async () => {
    setLoading(true);
    setMeals([]);
    setError(null);

    try {
      const token = await AsyncStorage.getItem('accessToken');
      if (!token) {
        setError("Lỗi xác thực: Không tìm thấy token. Vui lòng đăng nhập lại.");
        setLoading(false);
        return;
      }

      if (!selectedDate) {
        setError("Lỗi: Vui lòng chọn một ngày để xem lịch sử bữa ăn.");
        setLoading(false);
        return;
      }

      // Fetch all meals for the date using new API
      const isoDate = new Date(selectedDate).toISOString();
      const response = await axios.get('/meals', {
        params: {
          date: isoDate
        }
      });

      if (response.status === 200 && response.data && Array.isArray(response.data)) {
        // Group meals by mealType
        const groupedMeals = {};
        response.data.forEach(meal => {
          if (!groupedMeals[meal.mealType]) {
            groupedMeals[meal.mealType] = [];
          }
          groupedMeals[meal.mealType].push(meal);
        });
        
        setMeals(groupedMeals);
        
        if (Object.keys(groupedMeals).length === 0) {
          setError("Không có bữa ăn nào được ghi lại cho ngày này.");
        }
      } else {
        setMeals({});
        setError("Không có bữa ăn nào được ghi lại cho ngày này.");
      }
    } catch (apiError) {
      if (apiError.response && apiError.response.status === 404) {
        setMeals({});
        setError("Không có bữa ăn nào được ghi lại cho ngày này.");
      } else {
        setError(`Lỗi từ máy chủ khi lấy bữa ăn: ${apiError.message}`);
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    if (selectedDate) {
      getMealsByDate();
    } else {
      setMeals([]);
      setLoading(false);
      setError("Vui lòng chọn một ngày để xem lịch sử bữa ăn.");
    }
  }, [selectedDate]);

  const handleDeleteMeal = async (mealId) => {
    Alert.alert(
      "Xác nhận xóa",
      "Bạn có chắc chắn muốn xóa mục này khỏi bữa ăn không?",
      [
        {
          text: "Hủy",
          style: "cancel"
        },
        {
          text: "Xóa",
          onPress: async () => {
            try {
              await axios.delete(`/meals/${mealId}`);
              Alert.alert("Thành công", "Đã xóa thành công.");
              getMealsByDate(); 
            } catch (deleteError) {
              console.log("Lỗi khi xóa:", deleteError);
              Alert.alert("Lỗi xóa", deleteError.response?.data?.message || deleteError.message);
            }
          }
        }
      ]
    );
  };

  const orderedMealTypes = ['breakfast', 'lunch', 'dinner', 'snack'];

  return (
    <ScrollView style={styles.container}>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#00D4AA" />
          <Text style={styles.loadingText}>Đang tải dữ liệu bữa ăn...</Text>
        </View>
      ) : error && Object.keys(meals).length === 0 ? (
        <View style={styles.errorContainer}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : Object.keys(meals).length > 0 ? (
        orderedMealTypes.map((mealType, index) => (
          meals[mealType] && meals[mealType].length > 0 && (
            <View key={index} style={styles.mealContainer}>
              <Text style={styles.mealTitle}>
                {mealTypeTranslations[mealType] || mealType.charAt(0).toUpperCase() + mealType.slice(1)}
              </Text>
              {meals[mealType].map((meal, mealIndex) => (
                <View key={mealIndex} style={styles.mealItem}>
                  <View style={styles.dishEntryRow}>
                    <View style={styles.mealInfo}>
                      <Text style={styles.mealName}>
                        {meal.isIngredient 
                          ? meal.ingredientId?.name || 'Unknown Ingredient'
                          : meal.dishId?.name || 'Unknown Dish'}
                        {' ('}
                        {meal.quantity}g)
                      </Text>
                      <Text style={styles.mealNutrition}>
                        {meal.calories.toFixed(0)} kcal | P: {meal.protein.toFixed(1)}g | F: {meal.fat.toFixed(1)}g | C: {meal.carbs.toFixed(1)}g
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.deleteButton}
                      onPress={() => handleDeleteMeal(meal._id)}
                    >
                      <Text style={styles.deleteButtonText}>Xóa</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </View>
          )
        ))
      ) : (
        <View style={styles.noDataContainer}>
          <Text style={styles.noDataText}>Không có bữa ăn nào được ghi lại cho ngày này.</Text>
          <Text style={styles.noDataSubText}>Hãy thêm bữa ăn để theo dõi dinh dưỡng của bạn!</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 20,
    paddingHorizontal: 20,
    backgroundColor: '#F7F9FC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#555',
  },
  errorContainer: {
    backgroundColor: '#FFEBEE',
    borderColor: '#EF5350',
    borderWidth: 1,
    borderRadius: 8,
    padding: 20,
    marginVertical: 20,
    alignItems: 'flex-start',
  },
  errorText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#D32F2F',
    textAlign: 'left',
    marginBottom: 10,
  },
  noDataContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 50,
  },
  noDataText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#757575',
    marginBottom: 8,
  },
  noDataSubText: {
    fontSize: 14,
    color: '#9E9E9E',
    textAlign: 'center',
  },
  mealContainer: {
    backgroundColor: '#FFFFFF',
    padding: 15,
    marginBottom: 15,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 5,
    borderLeftWidth: 5,
    borderLeftColor: '#00D4AA',
  },
  mealTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2C3E50',
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#ECEFF1',
    paddingBottom: 5,
  },
  mealItem: {
    backgroundColor: '#FDFDFD',
    padding: 12,
    marginBottom: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  dishEntryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mealInfo: {
    flex: 1,
    marginRight: 10,
  },
  mealName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#34495E',
    marginBottom: 4,
  },
  mealNutrition: {
    fontSize: 13,
    color: '#757575',
  },
  deleteButton: {
    backgroundColor: '#FFEBEE',
    borderRadius: 5,
    paddingVertical: 8,
    paddingHorizontal: 15,
    justifyContent: 'center',
    alignItems: 'center',
    borderColor: '#EF5350',
    borderWidth: 1,
  },
  deleteButtonText: {
    color: '#D32F2F',
    fontSize: 14,
    fontWeight: 'bold',
  },
});

export default MealHistory;