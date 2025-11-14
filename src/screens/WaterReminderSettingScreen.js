import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Alert,
    SafeAreaView,
    ActivityIndicator, 
    Image,
    Linking
} from 'react-native';
import * as Notifications from 'expo-notifications';
import TimePickerModal from '../components/TimePickerModal';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import WaterGlassImage from '../../assets/waterglass.png';
import { generateSchedule } from '../utils/generateSchedule';
import axios from "axios";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { PUBLIC_SERVER_ENDPOINT } from "@env";
const BASE_URL = "http://192.168.1.5:9999/v1" 

// === HELPER FUNCTIONS ===
const timeToMinutes = (timeStr) => {
    if (!timeStr || !timeStr.includes(':')) return 0;
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
};

const getErrorMessage = (err) => {
    if (err.response) {
        return `Lỗi từ server: ${err.response.status}. Vui lòng thử lại.`;
    } else if (err.request) {
        return "Lỗi kết nối mạng. Vui lòng kiểm tra Internet và thử lại.";
    } else {
        return `Đã xảy ra lỗi: ${err.message}`;
    }
};

const WaterScheduleScreen = ({ navigation }) => {
    const [wakeUpTime, setWakeUpTime] = useState('06:00');
    const [sleepTime, setSleepTime] = useState('23:00');
    const [reminderGap, setReminderGap] = useState(90);
    const [schedule, setSchedule] = useState([]);
    const [expoPushToken, setExpoPushToken] = useState(null);

    const [selectedIndex, setSelectedIndex] = useState(null);
    const [showTimePicker, setShowTimePicker] = useState(false);
    const [mode, setMode] = useState('schedule');

    // === STATE ĐỂ XỬ LÝ LOADING/ERROR/PERMISSION ===
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [permissionStatus, setPermissionStatus] = useState('undetermined'); // 'granted', 'denied'

    useEffect(() => {
        const initializeScreen = async () => {
            setIsLoading(true);
            setError(null);
            let currentDeviceToken = null;

            try {
                const { status } = await Notifications.requestPermissionsAsync();
                if (status === 'granted') {
                    setPermissionStatus('granted');
                    console.log('Permission ok for notifications');
                    currentDeviceToken = (await Notifications.getExpoPushTokenAsync()).data;
                    setExpoPushToken(currentDeviceToken); // Set token mới của thiết bị
                } else {
                    setPermissionStatus('denied');
                    console.log('Permission denied for notifications');
                }
            } catch (e) {
                console.log('Lỗi lấy token', e);
                setPermissionStatus('denied');
                setError("Không thể lấy quyền thông báo. Vui lòng thử lại.");
            }

            try {
                const token = await AsyncStorage.getItem('accessToken');
                const fullUrl = `${BASE_URL}/water-reminder/reminder-schedule`;
                console.log("📡 Fetching data from:", fullUrl);

                const res = await axios.get(fullUrl, {
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`,
                    },
                    withCredentials: true,
                    timeout: 10000,
                });

                const data = res.data;
                console.log("Fetched data:", data);
                if (data) {
                    setWakeUpTime(data.wakeUpTime);
                    setSleepTime(data.sleepTime);
                    setReminderGap(data.reminderGap);
                    setSchedule(data.schedule);
                }
            } catch (err) {
                console.log('Lỗi fetch schedule:', err);
                setError(getErrorMessage(err));
            } finally {
                setIsLoading(false); 
            }
        };

        initializeScreen();

        const subscription = Notifications.addNotificationReceivedListener(notification => {
            console.log('🔔 Notification received in foreground:', notification);
            Alert.alert(
                notification.request.content.title || 'Thông báo',
                notification.request.content.body || 'Bạn có thông báo mới'
            );
        });

        return () => subscription.remove();
    }, []); 

    const handleTimePress = (index) => {
        setSelectedIndex(index);
        setMode('schedule');
        setShowTimePicker(true);
    };

    const handleTimeChange = (newTime) => {
        if (mode === 'schedule' && selectedIndex !== null) {
            const updated = [...schedule];
            updated[selectedIndex].time = newTime;
            updated.sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
            setSchedule(updated);
        } else if (mode === 'wakeUp') {
            setWakeUpTime(newTime);
            const updated = generateSchedule(newTime, sleepTime, reminderGap);
            setSchedule(updated);
        } else if (mode === 'sleep') {
            setSleepTime(newTime);
            const updated = generateSchedule(wakeUpTime, newTime, reminderGap);
            setSchedule(updated);
        }
        setShowTimePicker(false);
        setSelectedIndex(null);
    };

    const handleSave = async () => {
        if (permissionStatus !== 'granted') {
            Alert.alert('Chưa cấp quyền', 'Bạn cần cấp quyền thông báo trong Cài đặt để lưu lịch.');
            return;
        }

        if (!expoPushToken) {
            Alert.alert('Thiếu dữ liệu', 'Chưa lấy được token thông báo, vui lòng thử lại.');
            return;
        }
        
        console.log('✅ Đang lưu dữ liệu...', { wakeUpTime, sleepTime, reminderGap, expoPushToken, schedule: schedule });

        try {
            const token = await AsyncStorage.getItem('accessToken')
            await axios.post(`${BASE_URL}/water-reminder/reminder-setting`, {
                wakeUpTime,
                sleepTime,
                reminderGap,
                expoPushToken, // Token mới nhất của thiết bị
                schedule,
            }, {
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${token}`,
                },
                withCredentials: true,
                timeout: 10000,
            });
            Alert.alert('Đã lưu thành công!');
        } catch (err) {
            console.log('Lỗi lưu:', err);
            Alert.alert('Lỗi khi lưu dữ liệu', getErrorMessage(err));
        }
    };

    const validationHandler = (newTime) => {
        const newTimeMins = timeToMinutes(newTime);
        const wakeUpMins = timeToMinutes(wakeUpTime);
        const sleepMins = timeToMinutes(sleepTime);

        const isOvernightSchedule = sleepMins < wakeUpMins;

        if (mode === 'wakeUp') {
            const newWakeMins = newTimeMins;
            if (isOvernightSchedule) {
                if (newWakeMins <= sleepMins) {
                    return { success: false, message: `Giờ thức dậy (${newTime}) phải sau giờ ngủ (${sleepTime}).` };
                }
            } else {
                if (newWakeMins >= sleepMins) {
                    return { success: false, message: `Giờ thức dậy (${newTime}) phải trước giờ ngủ (${sleepTime}).` };
                }
            }
        }
        else if (mode === 'sleep') {
            const newSleepMins = newTimeMins;
            if (!isOvernightSchedule && newSleepMins <= wakeUpMins) {
                return { success: false, message: `Giờ ngủ (${newTime}) phải sau giờ thức dậy (${wakeUpTime}).` };
            }
        }
        else if (mode === 'schedule') {
            if (isOvernightSchedule) {
                const isValid = (newTimeMins >= wakeUpMins) || (newTimeMins <= sleepMins);
                if (!isValid) {
                    return { success: false, message: `Giờ nhắc nhở (${newTime}) phải trong khoảng ${wakeUpTime} - ${sleepTime} (qua đêm).` };
                }
            } else {
                const isValid = (newTimeMins >= wakeUpMins) && (newTimeMins <= sleepMins);
                if (!isValid) {
                    return { success: false, message: `Giờ nhắc nhở (${newTime}) phải trong khoảng ${wakeUpTime} - ${sleepTime}.` };
                }
            }
        }
        return { success: true };
    };

    const handleOpenTimePickerWithWarning = (targetMode) => {
        Alert.alert(
            "Tạo lại lịch?",
            "Việc này sẽ tạo lại toàn bộ lịch và xóa các tùy chỉnh giờ của bạn nếu bạn bấm lưu. Bạn có muốn tiếp tục?",
            [
                { text: "Hủy", style: "cancel" },
                {
                    text: "Đồng ý",
                    onPress: () => {
                        setMode(targetMode);
                        setShowTimePicker(true);
                    }
                }
            ]
        );
    };

    const handleChangeReminderGapWithWarning = (gap) => {
        if (gap === reminderGap) return; 

        Alert.alert(
            "Tạo lại lịch?",
            "Việc này sẽ tạo lại toàn bộ lịch và xóa các tùy chỉnh giờ của bạn nếu bạn bấm lưu. Bạn có muốn tiếp tục?",
            [
                { text: "Hủy", style: "cancel" },
                {
                    text: "Đồng ý",
                    onPress: () => {
                        setReminderGap(gap);
                        const updated = generateSchedule(wakeUpTime, sleepTime, gap);
                        setSchedule(updated);
                    }
                }
            ]
        );
    };

    const renderWaterGlass = (item, realIndex) => (
        <View key={realIndex} style={styles.glassContainer}>
            <Image source={WaterGlassImage} style={styles.glassImage} />
            <Text style={styles.amount}>{item.amount}</Text>
            <TouchableOpacity onPress={() => handleTimePress(realIndex)}>
                <Text style={styles.time}>{item.time}</Text>
            </TouchableOpacity>
        </View>
    );

    const renderContent = () => {
        if (isLoading) {
            return (
                <View style={styles.centeredView}>
                    <ActivityIndicator size="large" color="#3ECF8C" />
                    <Text style={{ marginTop: 10 }}>Đang tải dữ liệu lịch...</Text>
                </View>
            );
        }

        if (error) {
            return (
                <View style={styles.centeredView}>
                    <Icon name="alert-circle-outline" size={50} color="#E53935" />
                    <Text style={styles.errorText}>{error}</Text>
                    <TouchableOpacity
                        style={styles.retryButton}
                        onPress={() => navigation.replace('WaterScheduleScreen')} 
                    >
                        <Text style={styles.retryButtonText}>Thử lại</Text>
                    </TouchableOpacity>
                </View>
            );
        }

        // Nếu không load, không lỗi, hiển thị nội dung chính
        return (
            <>
                {permissionStatus === 'denied' && (
                    <View style={styles.warningBox}>
                        <Text style={styles.warningText}>
                            Bạn đã từ chối quyền thông báo. Tính năng nhắc nhở sẽ không hoạt động. 
                        </Text>
                        <TouchableOpacity
                            style={styles.settingsButton}
                            onPress={() => Linking.openSettings()} 
                        >
                            <Text style={styles.settingsButtonText}>Đi tới Cài đặt</Text>
                        </TouchableOpacity>
                    </View>
                )}
                <View style={styles.headerSingleLine}>
                    <Text style={styles.sleepLabel}>Lịch trình ngủ</Text>
                    <View style={styles.sleepTimes}>
                        <TouchableOpacity onPress={() => handleOpenTimePickerWithWarning('sleep')}>
                            <Text style={styles.timeEditable}>{sleepTime}</Text>
                        </TouchableOpacity>
                        <Text style={styles.hyphen}>-</Text>
                        <TouchableOpacity onPress={() => handleOpenTimePickerWithWarning('wakeUp')}>
                            <Text style={styles.timeEditable}>{wakeUpTime}</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.reminderSection}>
                    <Text style={styles.reminderTitle}>Khoảng thời gian nhắc nhở</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {[60, 90, 120].map((gap) => (
                            <TouchableOpacity
                                key={gap}
                                onPress={() => handleChangeReminderGapWithWarning(gap)}
                                style={{
                                    paddingHorizontal: 10,
                                    paddingVertical: 5,
                                    backgroundColor: reminderGap === gap ? '#3ECF8C' : '#ccc',
                                    borderRadius: 10,
                                    marginLeft: 10,
                                }}>
                                <Text style={{ color: '#fff' }}>{gap} phút</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                <ScrollView style={styles.glassGrid}>
                    {Array.from({ length: Math.ceil(schedule.length / 4) }).map((_, rowIndex) => (
                        <View key={rowIndex} style={styles.row}>
                            {schedule
                                .slice(rowIndex * 4, rowIndex * 4 + 4)
                                .map((item, i) => renderWaterGlass(item, rowIndex * 4 + i))}
                        </View>
                    ))}
                    <TouchableOpacity
                        style={[
                            styles.saveButton,
                            (permissionStatus !== 'granted') && styles.saveButtonDisabled
                        ]}
                        onPress={handleSave}
                        disabled={permissionStatus !== 'granted'} // Vô hiệu hóa nếu không có quyền
                    >
                        <Text style={styles.saveButtonText}>Lưu</Text>
                    </TouchableOpacity>
                </ScrollView>
            </>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Icon name="arrow-left" size={24} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Cài đặt lịch uống nước</Text>
                <View style={{ width: 24 }} />
            </View>

            {/* Render nội dung chính */}
            {renderContent()}

            <TimePickerModal
                visible={showTimePicker}
                initialTime={
                    mode === 'wakeUp' ? wakeUpTime :
                        mode === 'sleep' ? sleepTime :
                            (selectedIndex !== null && schedule[selectedIndex]) ? schedule[selectedIndex].time : '12:00'
                }
                onTimeChange={handleTimeChange}
                onCancel={() => setShowTimePicker(false)}
                compareTime={validationHandler} // Truyền hàm validation mới
            />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    header: {
        backgroundColor: '#3ECF8C',
        paddingTop: 50,
        paddingBottom: 20,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
    },
    glassImage: {
        width: 40,
        height: 60,
        resizeMode: 'contain',
        marginBottom: 8,
    },
    headerTitle: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
    headerSingleLine: {
        flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
        paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff',
    },
    sleepLabel: { fontSize: 16, fontWeight: 'bold', color: '#333' },
    sleepTimes: { flexDirection: 'row', alignItems: 'center' },
    timeEditable: { fontSize: 16, fontWeight: 'bold', color: '#3ECF8C', textDecorationLine: 'underline' },
    hyphen: { fontSize: 16, marginHorizontal: 5, color: '#333' },
    reminderSection: {
        paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff',
        borderBottomWidth: 1, borderBottomColor: '#e0e0e0',
    },
    reminderTitle: { fontSize: 16, color: '#333' },
    glassGrid: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
    row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 30 },
    glassContainer: { alignItems: 'center', flex: 1 },
    glassIcon: {
        width: 60, height: 80, backgroundColor: '#e0f7fa',
        borderRadius: 8, marginBottom: 8, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 5,
    },
    water: { width: 50, height: 60, backgroundColor: '#00bcd4', borderRadius: 6 },
    amount: { fontSize: 14, color: '#333', marginBottom: 4 },
    time: { fontSize: 14, color: '#666', textDecorationLine: 'underline' },
    saveButton: {
        backgroundColor: '#3ECF8C', marginHorizontal: 20, marginVertical: 20,
        paddingVertical: 15, borderRadius: 25, alignItems: 'center',
    },
    saveButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
    
    // === STYLE MỚI ===
    saveButtonDisabled: {
        backgroundColor: '#ccc',
    },
    centeredView: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    errorText: {
        fontSize: 16,
        color: '#E53935',
        textAlign: 'center',
        marginTop: 15,
        marginBottom: 20,
    },
    retryButton: {
        backgroundColor: '#3ECF8C',
        paddingHorizontal: 30,
        paddingVertical: 10,
        borderRadius: 20,
    },
    retryButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 16,
    },
    warningBox: {
        backgroundColor: '#FFF3CD',
        padding: 15,
        marginHorizontal: 20,
        marginTop: 10,
        borderRadius: 8,
        borderColor: '#FFEEBA',
        borderWidth: 1,
        marginBottom: 10
    },
    warningText: {
        color: '#856404',
        fontSize: 14,
        textAlign: 'center'
    },
    settingsButton: {
        backgroundColor: '#5cc66cff', 
        paddingHorizontal: 20,
        paddingVertical: 8,
        borderRadius: 8,
        width: '70%',
        alignSelf:'center'
    },
    settingsButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        textAlign: 'center'
    },
});

export default WaterScheduleScreen;