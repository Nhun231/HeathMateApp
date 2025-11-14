import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    ScrollView,
    TouchableOpacity,
    StyleSheet,
    SafeAreaView,
    Dimensions,
    StatusBar,
    Modal,
    Pressable,
    TextInput,
    KeyboardAvoidingView,
    Platform,
    TouchableWithoutFeedback,
    Keyboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from "../api/axios";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BarChart } from 'react-native-chart-kit';

import WeightChart from '../components/WeightChart';
import { useNavigation } from '@react-navigation/native';

const screenWidth = Dimensions.get('window').width;

function convertTo24Hour(time12h) {
    // Expects "05:09 PM"
    const [time, modifier] = time12h.split(' ');
    let [hours, minutes] = time.split(':');
    if (hours === '12') hours = '00';
    if (modifier === 'PM') hours = (parseInt(hours, 10) + 12).toString();
    return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`;
}

export default function PersonalScreen({ route }) {
    const { plan } = route.params || {};
    const [waterIntake, setWaterIntake] = useState(0);
    const [currentBMI, setCurrentBMI] = useState({});
    const [weightHistory, setWeightHistory] = useState([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [newWeight, setNewWeight] = useState(currentBMI.weight);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const navigation = useNavigation();

    const [waterData, setWaterData] = useState({ consumed: 0, target: 2000, history: [] });
    const [isLoadingWater, setIsLoadingWater] = useState(false);

    const [steps, setSteps] = useState(0);
    const [calories, setCalories] = useState(0);
    const [hourData, setHourData] = useState(Array(24).fill(0));
    const todayKey = new Date().toISOString().slice(0, 10);

    // const incrementWater = () => setWaterIntake((prev) => prev + 250);
    // const decrementWater = () => setWaterIntake((prev) => Math.max(0, prev - 250));

    useEffect(() => {
        const fetchWeightHistory = async () => {
            try {
                const res = await axios.get('/calculation/user/list');

                if (res.data && res.data.length > 0) {
                    setWeightHistory(res.data);
                    setCurrentBMI(res.data[res.data.length - 1]);
                    setWaterIntake((res.data[res.data.length - 1].waterNeeded || 2) * 1000)
                }
            } catch (error) {
                console.log('Error fetching weight history:', error);
            }
        };
        fetchWeightHistory();
    }, []);

    useEffect(() => {
        const fetchWaterData = async () => {
            setIsLoadingWater(true);
            try {
                const res = await axios.get('/water');
                setWaterData(res.data);
            } catch (error) {
                console.log('Error fetching water data:', error);
            } finally {
                setIsLoadingWater(false);
            }
        };
        fetchWaterData();
    }, []);
    useEffect(() => {
  const loadTodaySteps = async () => {
    try {
      const json = await AsyncStorage.getItem(`day_${todayKey}`);
      if (json) {
        const data = JSON.parse(json);
        setSteps(data.steps || 0);
        setCalories(data.calories || 0);
        setHourData(
          Array.isArray(data.hourData) && data.hourData.length === 24
            ? data.hourData
            : Array(24).fill(0)
        );
      }
    } catch (err) {
      console.log('Error loading step data:', err);
    }
  };

  loadTodaySteps();
  const interval = setInterval(loadTodaySteps, 3000);
  const unsubscribe = navigation.addListener('focus', loadTodaySteps);
  return () => {
    clearInterval(interval);
    unsubscribe();
  };
}, [todayKey, navigation]);

    const safeHourData = hourData.map((v) => (Number.isFinite(v) && v >= 0 ? v : 0));
    const chartHourData = safeHourData.every(v => v === 0) ? [0, ...safeHourData.slice(1)] : safeHourData;
    
    const modifyWater = async (amount) => {
        if (amount < 0 && waterData.consumed < Math.abs(amount)) return; // Prevent negative total
        try {
            const res = await axios.post('/water',
                { amount: Math.abs(amount) }, // backend expects positive amount
            );
            setWaterData(res.data);
        } catch (error) {
            console.log('Error updating water intake:', error);
        }
    };

    const incrementWater = () => modifyWater(250);
    // const decrementWater = () => modifyWater(-250);

    const openWeightModal = () => {
        setNewWeight(currentBMI.weight);
        setModalVisible(true);
    };
    const closeWeightModal = () => setModalVisible(false);

    const incrementNewWeight = () => setNewWeight(w => parseFloat((w + 0.1).toFixed(1)));
    const decrementNewWeight = () => setNewWeight(w => Math.max(0, parseFloat((w - 0.1).toFixed(1))));

    const handleUpdateWeight = async () => {
        setIsSubmitting(true);
        try {
            const weightNum = parseFloat(newWeight);
            if (isNaN(weightNum) || weightNum <= 0) {
                setIsSubmitting(false);
                return;
            }
            // Fetch newest calculation for required fields
            const newestRes = await axios.get('/calculation/user/latest');
            const newest = newestRes.data;
            // Use newest calculation fields, but update weight
            const payload = {
                gender: newest.gender,
                age: newest.age,
                height: newest.height,
                weight: weightNum,
                activityLevel: newest.activityLevel,
            };
            await axios.post('/calculation', payload);
            setModalVisible(false);
            // Refresh weight history
            const res = await axios.get('/calculation/user/list');
            setWeightHistory(res.data);
            //rsetCurrentBMI(weightNum);
        } catch (error) {
            console.log('Error updating weight:', error);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#3ECF8C' }}>
            {/* Header */}
            <View style={styles.header}>
                <View style={styles.headerContent}>
                    <View style={styles.profileAvatar}>
                        <Ionicons name="person" size={24} color="#10b981" />
                    </View>

                </View>
            </View>

            <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
                {/* HIỂN KẾ HOẠCH DINH DƯỠNG */}
                {plan && (
                    <View style={styles.dietPlanBox}>
                        <Text style={styles.dietPlanText}>
                            Kế hoạch dinh dưỡng tương ứng của bạn:
                        </Text>
                        <Text style={styles.dietPlanCalories}>
                            {plan.dailyCalories} calo/ngày
                        </Text>
                        <Text style={styles.safeNote}>Để an toàn, mức chênh lệch 500 calo là hợp lý.</Text>
                        {typeof plan.durationDays === 'number' && plan.durationDays > 0 && (
                            <Text style={styles.planInfo}>Thời gian: {plan.durationDays} ngày</Text>
                        )}
                        {typeof plan.targetWeightChange === 'number' && plan.targetWeightChange > 0 && (
                            <Text style={styles.planInfo}>Số cân nặng cần thay đổi: {plan.targetWeightChange} kg</Text>
                        )}
                    </View>
                )}

                {/* BMI Section */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Chỉ số khối cơ thể (BMI)</Text>
                        <Ionicons name="ellipsis-horizontal" size={20} color="#9ca3af" />
                    </View>

                    <View style={styles.card}>
                        <View style={styles.bmiCenter}>
                            <Text style={styles.bmiLabel}>BMI</Text>
                            <Text style={styles.bmiValue}>{currentBMI.bmi ?? '--'}</Text>
                            <View style={styles.timestampRow}>
                                <Ionicons name="time-outline" size={16} color="#9ca3af" />
                                <Text style={styles.timestampText}>
                                    {currentBMI.createdAt ? new Date(currentBMI.createdAt).toLocaleString() : '--'}
                                </Text>
                            </View>
                            <Text style={styles.updateText}>Cập nhật cân nặng</Text>
                        </View>

                        <View style={styles.statsRow}>
                            <View style={styles.statItem}>
                                <Text style={styles.statValue}>{currentBMI.height ?? '--'} cm</Text>
                                <Text style={styles.statLabel}>Chiều cao</Text>
                            </View>
                            <View style={styles.statItem}>
                                <Text style={styles.statValue}>{currentBMI.weight ?? '--'} kg</Text>
                                <Text style={styles.statLabel}>Cân nặng</Text>
                            </View>
                        </View>
                        <View style={styles.statItem}>
                            <Text style={styles.statValue}>{currentBMI.tdee ?? '--'}</Text>
                            <Text style={styles.statLabel}>TDEE</Text>
                        </View>
                    </View>
                </View>

                {/* Water Intake Section */}
                <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('WaterDetailScreen')}>
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Bạn nên uống bao nhiêu nước</Text>
                            <Ionicons name="ellipsis-horizontal" size={20} color="#9ca3af" />
                        </View>

                        <View style={styles.card}>
                            <View style={styles.waterCenter}>
                                <View style={styles.waterValueRow}>
                                    <Text style={styles.waterValue}>{waterData.consumed}</Text>
                                    <Text style={styles.waterUnit}>ml / {waterData.target}ml</Text>
                                </View>
                                <Text style={styles.waterLabel}>Lượng nước bạn đã uống hôm nay</Text>
                                {/* Last water time */}
                                <Text style={styles.lastWaterTime}>
                                    Lần cuối uống nước:{' '}
                                    {Array.isArray(waterData.history) && waterData.history.length > 0 && waterData.date
                                        ? (() => {
                                            const last = waterData.history[0];
                                            // Kết hợp ngày và giờ, ví dụ "2025-07-14 05:09 PM"
                                            const [year, month, day] = waterData.date.split('-');
                                            const [time, modifier] = last.time.split(' ');
                                            let [hours, minutes] = time.split(':');

                                            if (hours === '12') hours = '00';
                                            if (modifier === 'PM') hours = (parseInt(hours, 10) + 12).toString();

                                            // Tạo Date object trực tiếp 
                                            const localDate = new Date(
                                                Number(year),
                                                Number(month) - 1,
                                                Number(day),
                                                Number(hours),
                                                Number(minutes)
                                            );

                                            // Format ra dạng "HH:mm DD/MM/YYYY"
                                            const pad = n => n.toString().padStart(2, '0');
                                            return `${pad(localDate.getHours())}:${pad(localDate.getMinutes())} ${pad(localDate.getDate())}/${pad(localDate.getMonth() + 1)}/${pad(localDate.getFullYear())}`;
                                        })()
                                        : '--'}
                                </Text>
                                <View style={styles.waterControls}>
                                    <TouchableOpacity
                                        style={styles.waterButton}
                                        onPress={incrementWater}
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons name="add" size={20} color="#06b6d4" />
                                    </TouchableOpacity>
                                </View>
                            </View>
                            {/* Optionally, show history here */}
                        </View>
                    </View>
                </TouchableOpacity>

                {/* Goals Section */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Mục tiêu</Text>
                        {/*<Text style={styles.suggestionText}>(gợi ý) 55.62 kg</Text>*/}
                    </View>

                    <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('WeightDetailScreen')}>
                        <View style={styles.card}>
                            <View style={styles.goalHeader}>
                                <Text style={styles.goalTitle}>Cân nặng</Text>
                                <TouchableOpacity style={styles.addButton} activeOpacity={0.7} onPress={openWeightModal}>
                                    <Ionicons name="add" size={16} color="#374151" />
                                </TouchableOpacity>
                            </View>

                            {/* Weight Chart */}
                            <View style={styles.chartContainer}>
                                <WeightChart weightHistory={weightHistory} />
                            </View>
                        </View>
                    </TouchableOpacity>
                </View>
                <TouchableOpacity activeOpacity={0.8} onPress={() => navigation.navigate('StepHistoryScreen')}>
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Bước chân hôm nay</Text>
                            <Ionicons name="ellipsis-horizontal" size={20} color="#9ca3af" />
                        </View>

                        <View style={styles.card}>
                            <View style={styles.stepStats}>
                                <View style={styles.stepStatItem}>
                                    <Text style={styles.stepStatValue}>👣 {steps.toLocaleString()}</Text>
                                    <Text style={styles.stepStatLabel}>Bước chân</Text>
                                </View>
                                <View style={styles.stepStatItem}>
                                    <Text style={styles.stepStatValue}>🔥 {calories.toFixed(0)}</Text>
                                    <Text style={styles.stepStatLabel}>Kcal</Text>
                                </View>
                            </View>

                            {/* 24h Bar Chart */}
                            <View style={styles.stepChartContainer}>
                                <BarChart
                                    data={{
                                        labels: Array.from({ length: 24 }, (_, i) => (i % 4 === 0 ? `${i}h` : '')),
                                        datasets: [{ data: chartHourData }],
                                    }}
                                    width={screenWidth -64}
                                    height={180}
                                    fromZero
                                    withInnerLines={false}
                                    withHorizontalLabels={false}
                                    showValuesOnTopOfBars={false}
                                    chartConfig={{
                                        backgroundGradientFrom: '#fff',
                                        backgroundGradientTo: '#fff',
                                        fillShadowGradient: '#3ECF8C',
                                        fillShadowGradientOpacity: 0.9,
                                        color: () => '#3ECF8C',
                                        labelColor: () => '#aaa',
                                        barPercentage: 0.25,
                                        decimalPlaces: 0,
                                    }}
                                    style={{ borderRadius: 12 }}
                                />
                            </View>
                        </View>
                    </View>
                </TouchableOpacity>
                {/* Chat Section */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Chat với chuyên gia</Text>
                    </View>

                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('ChatList')}
                        style={styles.card}
                    >
                        <View style={styles.chatContent}>
                            <Ionicons name="chatbubbles" size={24} color="#4CD08D" />
                            <View style={styles.chatText}>
                                <Text style={styles.chatTitle}>Nhắn tin với chuyên gia dinh dưỡng</Text>
                                <Text style={styles.chatSubtitle}>Nhận tư vấn trực tiếp từ chuyên gia</Text>
                            </View>
                            <Ionicons name="chevron-forward" size={20} color="#9ca3af" />
                        </View>
                    </TouchableOpacity>
                </View>
            </ScrollView>
            {/* Weight Update Modal */}
            <Modal
                visible={modalVisible}
                transparent
                animationType="slide"
                onRequestClose={closeWeightModal}
            >
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={{ flex: 1, justifyContent: 'flex-end' }}
                >
                    <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
                            <View style={{ backgroundColor: 'white', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24 }}>
                                <Text style={{ fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 16 }}>Cập nhật cân nặng</Text>
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                                    <TouchableOpacity onPress={decrementNewWeight} style={{ padding: 16 }}>
                                        <Ionicons name="remove" size={24} color="#10b981" />
                                    </TouchableOpacity>
                                    <TextInput
                                        style={{ fontSize: 32, fontWeight: 'bold', marginHorizontal: 16, textAlign: 'center', minWidth: 60 }}
                                        value={String(newWeight)}
                                        onChangeText={text => {
                                            const cleaned = text.replace(/[^0-9.]/g, '');
                                            setNewWeight(cleaned === '' ? 0 : parseFloat(cleaned));
                                        }}
                                        keyboardType="numeric"
                                        maxLength={6}
                                    />
                                    <TouchableOpacity onPress={incrementNewWeight} style={{ padding: 16 }}>
                                        <Ionicons name="add" size={24} color="#10b981" />
                                    </TouchableOpacity>
                                </View>
                                <View style={{ flexDirection: 'row', justifyContent: 'center', marginBottom: 16 }}>
                                    <Text style={{ fontWeight: 'bold', color: '#10b981' }}>kg</Text>
                                </View>
                                <TouchableOpacity
                                    style={{ backgroundColor: '#10b981', borderRadius: 24, paddingVertical: 12, alignItems: 'center', marginBottom: 8 }}
                                    onPress={handleUpdateWeight}
                                    disabled={isSubmitting}
                                >
                                    <Text style={{ color: 'white', fontSize: 18, fontWeight: 'bold' }}>{isSubmitting ? 'Đang cập nhật...' : 'Cập nhật'}</Text>
                                </TouchableOpacity>
                                <Pressable onPress={closeWeightModal} style={{ alignItems: 'center', marginTop: 8 }}>
                                    <Text style={{ color: '#6b7280' }}>Hủy</Text>
                                </Pressable>
                            </View>
                        </View>
                    </TouchableWithoutFeedback>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f9fafb',
    },
    header: {
        backgroundColor: '#3ECF8C',
        paddingHorizontal: 16,
        paddingTop: 0, // flush with top
        paddingBottom: 12,
    },
    headerContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 16,
    },
    profileAvatar: {
        width: 48,
        height: 48,
        backgroundColor: 'white',
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    headerText: {
        color: 'white',
        fontSize: 14,
    },
    content: {
        flex: 1,
        padding: 16,
        backgroundColor: '#f9fafb',
    },
    section: {
        marginBottom: 24,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#1f2937',
    },
    suggestionText: {
        fontSize: 14,
        color: '#3b82f6',
    },
    card: {
        backgroundColor: 'white',
        borderRadius: 12,
        padding: 24,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.1,
        shadowRadius: 3.84,
        elevation: 5,
    },
    bmiCenter: {
        alignItems: 'center',
        marginBottom: 24,
    },
    bmiLabel: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1f2937',
        marginBottom: 4,
    },
    bmiValue: {
        fontSize: 36,
        fontWeight: 'bold',
        color: '#ef4444',
        marginBottom: 8,
    },
    timestampRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 4,
    },
    timestampText: {
        fontSize: 14,
        color: '#9ca3af',
    },
    updateText: {
        fontSize: 14,
        color: '#f59e0b',
    },
    statsRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
    },
    statItem: {
        alignItems: 'center',
    },
    statValue: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1f2937',
    },
    statLabel: {
        fontSize: 14,
        color: '#9ca3af',
        marginTop: 4,
    },
    waterCenter: {
        alignItems: 'center',
        marginBottom: 24,
    },
    waterValueRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        marginBottom: 4,
    },
    waterValue: {
        fontSize: 36,
        fontWeight: 'bold',
        color: '#ef4444',
    },
    waterUnit: {
        fontSize: 18,
        color: '#9ca3af',
        marginLeft: 4,
    },
    waterLabel: {
        fontSize: 14,
        color: '#9ca3af',
        marginBottom: 24,
    },
    waterControls: {
        flexDirection: 'row',
        gap: 16,
        marginBottom: 24,
    },
    waterButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: '#06b6d4',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
    },
    waterInfo: {
        gap: 12,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    infoText: {
        fontSize: 14,
        color: '#9ca3af',
    },
    goalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    goalTitle: {
        fontSize: 18,
        fontWeight: '500',
        color: '#1f2937',
    },
    addButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#d1d5db',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
    },
    chatContent: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
    },
    chatText: {
        flex: 1,
        marginLeft: 12,
    },
    chatTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#374151',
        marginBottom: 2,
    },
    chatSubtitle: {
        fontSize: 14,
        color: '#6b7280',
    },
    chartContainer: {
        position: 'relative',
        height: 180,
        borderRadius: 8,
        overflow: 'hidden',
    },
    chartLabels: {
        position: 'absolute',
        left: 16,
        top: 0,
        bottom: 0,
        justifyContent: 'space-between',
    },
    chartLabel: {
        fontSize: 14,
        color: '#4b5563',
        position: 'absolute',
    },
    fab: {
        position: 'absolute',
        bottom: 80,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#06b6d4',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 4.65,
        elevation: 8,
    },
    dietPlanBox: {
        backgroundColor: '#fcfcfcff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
        elevation: 4,
        alignItems: 'center',
    },
    dietPlanText: {
        fontSize: 16,
        color: '#000000ff',
        fontWeight: 'bold',
        marginBottom: 8,
    },
    dietPlanCalories: {
        fontSize: 24,
        color: '#059669',
        fontWeight: 'bold',
    },
    safeNote: {
        fontSize: 14,
        color: '#ef4444',
        marginTop: 8,
        textAlign: 'center',
    },
    planInfo: {
        fontSize: 14,
        color: '#374151',
        marginTop: 4,
        textAlign: 'center',
    },
    lastWaterTime: {
        fontSize: 13,
        color: '#06b6d4',
        marginBottom: 8,
        textAlign: 'center',
    },
    stepStats: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        marginBottom: 20,
    },
    stepStatItem: {
        alignItems: 'center',
    },
    stepStatValue: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1f2937',
    },
    stepStatLabel: {
        fontSize: 14,
        color: '#9ca3af',
        marginTop: 4,
    },
    stepChartContainer: {
        alignItems: 'center',
        marginTop: 8,
        marginLeft: -55,
    },
});