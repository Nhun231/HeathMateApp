import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    TextInput,
    Dimensions,
    Alert,
    KeyboardAvoidingView,
    Platform,
    TouchableWithoutFeedback,
    Keyboard,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';

const { width } = Dimensions.get('window');
const CLOCK_SIZE = 250;
const CENTER = CLOCK_SIZE / 2;
const HOUR_RADIUS = CENTER - 40;
const MINUTE_RADIUS = CENTER - 30;

const TimePickerModal = ({
    visible,
    initialTime,
    onTimeChange,
    onCancel,
    compareTime, // Prop này giờ sẽ trả về { success, message }
}) => {
    const [mode, setMode] = useState('hour');
    const [hours, setHours] = useState('12');
    const [minutes, setMinutes] = useState('00');
    const [showKeyboard, setShowKeyboard] = useState(false);

    useEffect(() => {
        if (visible && initialTime) { // Chỉ cập nhật khi modal mở và có initialTime
            const [h, m] = initialTime.split(':');
            setHours(h ?? '12');
            setMinutes(m ?? '00');
            setMode('hour');
            setShowKeyboard(false);
        }
    }, [initialTime, visible]); // Chạy khi 'visible' đổi thành true

    // Helper: validate and format time parts -> returns { valid, newTime, error }
    const validateAndFormatTime = (hStr, mStr) => {
        const hs = (hStr ?? '').toString().trim();
        const ms = (mStr ?? '').toString().trim();

        if (hs.length === 0 || ms.length === 0) {
            return { valid: false, error: 'Vui lòng nhập đầy đủ giờ và phút' };
        }
        if (!/^\d+$/.test(hs) || !/^\d+$/.test(ms)) {
            return { valid: false, error: 'Giờ và phút phải là số' };
        }
        const h = parseInt(hs, 10);
        const m = parseInt(ms, 10);
        if (isNaN(h) || isNaN(m)) {
            return { valid: false, error: 'Giờ hoặc phút không hợp lệ' };
        }
        if (h < 0 || h > 23) {
            return { valid: false, error: 'Giờ chỉ được trong khoảng từ 00 đến 23' };
        }
        if (m < 0 || m > 59) {
            return { valid: false, error: 'Phút chỉ được trong khoảng từ 00 đến 59' };
        }
        const newTime = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
        return { valid: true, newTime };
    };

    const handleHourSelect = (h) => {
        setHours(h.toString().padStart(2, '0'));
        setMode('minute');
    };

    const handleMinuteSelect = (m) => {
        const mm = m.toString().padStart(2, '0');
        const { valid, newTime, error } = validateAndFormatTime(hours, mm);
        if (!valid) {
            Alert.alert('Lỗi', error);
            return;
        }

        // === CẬP NHẬT LOGIC 1 ===
        if (compareTime) {
            const validationResult = compareTime(newTime);
            if (validationResult && validationResult.success === false) {
                Alert.alert('Thời gian không hợp lệ', validationResult.message || 'Lỗi không xác định.');
                return; // Dừng lại
            }
        }
        // =========================

        onTimeChange(newTime);
    };

    const handleConfirmKeyboard = () => {
        const { valid, newTime, error } = validateAndFormatTime(hours, minutes);
        if (!valid) {
            Alert.alert('Lỗi', error);
            return;
        }

        // === CẬP NHẬT LOGIC 2 ===
        if (compareTime) {
            const validationResult = compareTime(newTime);
            if (validationResult && validationResult.success === false) {
                Alert.alert('Thời gian không hợp lệ', validationResult.message || 'Lỗi không xác định.');
                return; // Dừng lại
            }
        }
        // =========================

        onTimeChange(newTime);
        setShowKeyboard(false);
    };

    const handleOkPress = () => {
        const { valid, newTime, error } = validateAndFormatTime(hours, minutes);
        if (!valid) {
            Alert.alert('Lỗi', error);
            return;
        }
        
        // === CẬP NHẬT LOGIC 3 ===
        if (compareTime) {
            const validationResult = compareTime(newTime);
            if (validationResult && validationResult.success === false) {
                Alert.alert('Thời gian không hợp lệ', validationResult.message || 'Lỗi không xác định.');
                return; // Dừng lại
            }
        }
        // =========================
        
        onTimeChange(newTime);
    };

    // sanitize input as user types (remove non-digits)
    const onHoursChange = (text) => {
        const filtered = text.replace(/\D/g, '').slice(0, 2); // only digits, max 2
        setHours(filtered);
    };
    const onMinutesChange = (text) => {
        const filtered = text.replace(/\D/g, '').slice(0, 2);
        setMinutes(filtered);
    };

    // optional: pad on blur so UI shows 2 digits
    const onHoursBlur = () => {
        if (hours.length === 0) return;
        const num = parseInt(hours, 10);
        if (!isNaN(num)) {
            setHours(num.toString().padStart(2, '0'));
        }
    };
    const onMinutesBlur = () => {
        if (minutes.length === 0) return;
        const num = parseInt(minutes, 10);
        if (!isNaN(num)) {
            setMinutes(num.toString().padStart(2, '0'));
        }
    };

    const renderHourClock = () => {
        const hourItems = [];
        for (let i = 0; i < 24; i++) {
            const isInner = i >= 12;
            const angle = (i % 12) * 30 - 90;
            const rad = (angle * Math.PI) / 180;
            const radius = isInner ? HOUR_RADIUS - 30 : HOUR_RADIUS;
            const x = CENTER + radius * Math.cos(rad);
            const y = CENTER + radius * Math.sin(rad);

            hourItems.push(
                <TouchableOpacity
                    key={i}
                    onPress={() => handleHourSelect(i)}
                    activeOpacity={0.7}
                    style={[
                        styles.clockNumber,
                        {
                            left: x - 15,
                            top: y - 15,
                            backgroundColor:
                                parseInt(hours, 10) === i ? '#673AB7' : 'transparent',
                        },
                    ]}>
                    <Text
                        style={{
                            color: parseInt(hours, 10) === i ? '#fff' : '#333',
                            fontWeight: 'bold',
                        }}>
                        {i}
                    </Text>
                </TouchableOpacity>
            );
        }
        return hourItems;
    };

    const renderMinuteClock = () => {
        const minuteItems = [];
        for (let i = 0; i < 60; i += 5) {
            const angle = i * 6 - 90;
            const rad = (angle * Math.PI) / 180;
            const x = CENTER + MINUTE_RADIUS * Math.cos(rad);
            const y = CENTER + MINUTE_RADIUS * Math.sin(rad);

            minuteItems.push(
                <TouchableOpacity
                    key={i}
                    onPress={() => handleMinuteSelect(i)}
                    activeOpacity={0.7}
                    style={[
                        styles.clockNumber,
                        {
                            left: x - 15,
                            top: y - 15,
                            backgroundColor:
                                parseInt(minutes, 10) === i ? '#673AB7' : 'transparent',
                        },
                    ]}>
                    <Text
                        style={{
                            color: parseInt(minutes, 10) === i ? '#fff' : '#333',
                            fontWeight: 'bold',
                        }}>
                        {i.toString().padStart(2, '0')}
                    </Text>
                </TouchableOpacity>
            );
        }
        return minuteItems;
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onCancel}>
            <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
                <View style={styles.overlay}>
                    <KeyboardAvoidingView
                        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                        style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
                    >
                        <View style={styles.modal}>
                            <Text style={styles.title}>
                                {showKeyboard
                                    ? 'Nhập giờ'
                                    : mode === 'hour'
                                        ? 'Chọn giờ'
                                        : 'Chọn phút'}
                            </Text>

                            <View style={styles.clockContainer}>
                                <View style={styles.timeDisplay}>
                                    <TextInput
                                        style={styles.timeInput}
                                        value={hours}
                                        onChangeText={onHoursChange}
                                        keyboardType="numeric"
                                        maxLength={2}
                                        onBlur={onHoursBlur}
                                        placeholder="hh"
                                        placeholderTextColor="#bbb"
                                    />
                                    <Text style={styles.separator}>:</Text>
                                    <TextInput
                                        style={styles.timeInput}
                                        value={minutes}
                                        onChangeText={onMinutesChange}
                                        keyboardType="numeric"
                                        maxLength={2}
                                        onBlur={onMinutesBlur}
                                        placeholder="mm"
                                        placeholderTextColor="#bbb"
                                    />
                                </View>

                                {!showKeyboard && (
                                    <View style={styles.clock}>
                                        {mode === 'hour' ? renderHourClock() : renderMinuteClock()}
                                        <View style={styles.clockCenter} />
                                    </View>
                                )}
                            </View>

                            <View style={styles.buttonRow}>
                                <TouchableOpacity
                                    onPress={() => setShowKeyboard(!showKeyboard)}
                                    style={styles.iconButton}>
                                    <Icon
                                        name={showKeyboard ? 'access-time' : 'keyboard'}
                                        size={24}
                                        color="#666"
                                    />
                                </TouchableOpacity>
                                <TouchableOpacity onPress={onCancel}>
                                    <Text style={styles.cancelText}>Hủy</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    onPress={() => {
                                        if (showKeyboard) {
                                            handleConfirmKeyboard();
                                        } else {
                                            handleOkPress();
                                        }
                                    }}>
                                    <Text
                                        style={[
                                            styles.cancelText,
                                            { color: '#673AB7', fontWeight: 'bold' },
                                        ]}>
                                        OK
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    </KeyboardAvoidingView>
                </View>
            </TouchableWithoutFeedback>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modal: {
        backgroundColor: '#f0e6ff',
        borderRadius: 20,
        padding: 20,
        width: width * 0.9,
        maxWidth: 350,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        textAlign: 'center',
        marginBottom: 20,
        color: '#333',
    },
    clockContainer: {
        alignItems: 'center',
    },
    timeDisplay: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
    },
    timeInput: {
        fontSize: 48,
        fontWeight: 'bold',
        color: '#673AB7',
        textAlign: 'center',
        minWidth: 80,
        borderBottomWidth: 2,
        borderBottomColor: '#673AB7',
    },
    separator: {
        fontSize: 48,
        fontWeight: 'bold',
        color: '#333',
        marginHorizontal: 10,
    },
    clock: {
        width: CLOCK_SIZE,
        height: CLOCK_SIZE,
        borderRadius: CLOCK_SIZE / 2,
        backgroundColor: '#fff',
        position: 'relative',
        marginBottom: 20,
    },
    clockNumber: {
        position: 'absolute',
        width: 30,
        height: 30,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
    },
    clockCenter: {
        position: 'absolute',
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#673AB7',
        left: CENTER - 6,
        top: CENTER - 6,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
    },
    cancelText: {
        fontSize: 16,
        color: '#666',
    },
    iconButton: {
        padding: 10,
    },
});

export default TimePickerModal;