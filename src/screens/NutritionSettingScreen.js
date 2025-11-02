import React, { useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert
} from 'react-native';
import Slider from '@react-native-community/slider';
import PieChart from 'react-native-pie-chart';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import axios from '../api/axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';

export default function NutritionSettingScreen({ navigation }) {
    const [carbs, setCarbs] = useState(35);
    const [protein, setProtein] = useState(35);
    const [fat, setFat] = useState(25);
    const [fiber, setFiber] = useState(5);
    const [tdee, setTdee] = useState(2000);

    useFocusEffect(
        useCallback(() => {
            const fetchData = async () => {
                try {
                    const res = await axios.get('/calculation/user/latest');
                    const data = res.data;
                    
                    // Calculate percentages from grams
                    if (data.tdee) {
                        const carbPercent = ((data.carbs ?? 0) * 4 / data.tdee) * 100;
                        const proteinPercent = ((data.protein ?? 0) * 4 / data.tdee) * 100;
                        const fatPercent = ((data.fat ?? 0) * 9 / data.tdee) * 100;
                        const fiberPercent = ((data.fiber ?? 0) * 2 / data.tdee) * 100;
                        
                        setCarbs(carbPercent.toFixed(1));
                        setProtein(proteinPercent.toFixed(1));
                        setFat(fatPercent.toFixed(1));
                        setFiber(fiberPercent.toFixed(1));
                    }
                    setTdee(data.tdee || 2000);
                } catch (err) {
                    console.log(err);
                    Alert.alert('Lỗi', 'Không thể tải dữ liệu dinh dưỡng');
                }
            };
            fetchData();
        }, [])
    );

    const handleSave = async () => {
        const totalPercent = Number(carbs) + Number(protein) + Number(fat) + Number(fiber);
        if (totalPercent > 100) {
            Alert.alert('Lỗi', `Tổng phần trăm vượt quá 100% (hiện tại: ${totalPercent.toFixed(1)}%)`);
            return;
        }
        if (totalPercent < 100) {
            Alert.alert('Cảnh báo', `Tổng phần trăm thấp hơn 100% (hiện tại: ${totalPercent.toFixed(1)}%)`);
        }
        try {
            // Convert percentages to grams
            const carbsGrams = ((tdee * Number(carbs)) / 100 / 4).toFixed(1);
            const proteinGrams = ((tdee * Number(protein)) / 100 / 4).toFixed(1);
            const fatGrams = ((tdee * Number(fat)) / 100 / 9).toFixed(1);
            const fiberGrams = ((tdee * Number(fiber)) / 100 / 2).toFixed(1);
            
            await axios.patch('/calculation/update/nutrient', {
                carbs: Number(carbsGrams),
                protein: Number(proteinGrams),
                fat: Number(fatGrams),
                fiber: Number(fiberGrams),
            });

            Alert.alert('Thành công', 'Đã lưu cài đặt dinh dưỡng', [
                { text: 'OK', onPress: () => navigation.goBack() },
            ]);
        } catch (err) {
            console.log(err);
            Alert.alert('Lỗi', err.response?.data?.message || 'Lỗi khi lưu cài đặt');
        }
    };

    return (
        <ScrollView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <Icon name="arrow-left" size={24} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Cài đặt dinh dưỡng</Text>
                <View style={{ width: 24 }} />
            </View>

            {/* Pie Chart */}
            <Text style={styles.sectionTitle}>Sơ đồ phân bổ dinh dưỡng</Text>
            <View style={styles.chartContainer}>
                <PieChart
                    widthAndHeight={220}
                    series={[carbs, protein, fat, fiber]}
                    sliceColor={['#2196F3', '#FFC107', '#9C27B0', '#4CAF50']}
                    coverRadius={0.45}
                    coverFill={'#FFF'}
                />
                <Text style={styles.chartCenterText}>{carbs + protein + fat + fiber}%</Text>
            </View>

            {/* Sliders */}
            <MacroSlider name="Tinh bột" value={carbs} onValueChange={setCarbs} color="#2196F3" totalCalories={tdee} />
            <MacroSlider name="Chất đạm" value={protein} onValueChange={setProtein} color="#FFC107" totalCalories={tdee} />
            <MacroSlider name="Chất béo" value={fat} onValueChange={setFat} color="#9C27B0" totalCalories={tdee} />
            <MacroSlider name="Chất xơ" value={fiber} onValueChange={setFiber} color="#4CAF50" totalCalories={tdee} />

            <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
                <Text style={styles.saveButtonText}>Lưu</Text>
            </TouchableOpacity>
        </ScrollView>
    );
}

function MacroSlider({ name, value, onValueChange, color, totalCalories }) {
    const grams = Math.round((totalCalories * value) / 100 / 4);
    const calories = Math.round((totalCalories * value) / 100);

    const adjustValue = (amount) => {
        const newValue = value + amount;
        if (newValue >= 0 && newValue <= 100) {
            onValueChange(newValue);
        }
    };

    return (
        <View style={styles.sliderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={styles.macroName}>{name}</Text>
            </View>
            <View style={styles.macroNumbers}>
                <Text>{grams} g</Text>
                <Text>{value}%</Text>
                <Text>{calories} Kcal</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <TouchableOpacity onPress={() => adjustValue(-1)}>
                    <Icon name="minus-circle" size={28} color={color} />
                </TouchableOpacity>
                <Slider
                    style={{ flex: 1, marginHorizontal: 10 }}
                    minimumValue={0}
                    maximumValue={100}
                    step={1}
                    value={value}
                    onValueChange={onValueChange}
                    minimumTrackTintColor={color}
                    thumbTintColor={color}
                />
                <TouchableOpacity onPress={() => adjustValue(1)}>
                    <Icon name="plus-circle" size={28} color={color} />
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9F9F9' },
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
    headerTitle: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
    sectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#3ECF8C',
        textAlign: 'center',
        marginTop: 20,
    },
    chartContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 15,
        backgroundColor: '#fff',
        padding: 20,
        borderRadius: 15,
        marginHorizontal: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    chartCenterText: { position: 'absolute', fontSize: 24, fontWeight: 'bold', color: 'red' },
    sliderRow: {
        marginHorizontal: 20,
        marginVertical: 15,
        backgroundColor: '#fff',
        borderRadius: 15,
        padding: 15,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
        elevation: 3,
    },
    dot: { width: 12, height: 12, borderRadius: 6, marginRight: 10 },
    macroName: { fontWeight: 'bold', fontSize: 16 },
    macroNumbers: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 10,
        marginBottom: 10,
    },
    saveButton: {
        backgroundColor: 'orange',
        alignSelf: 'center',
        paddingVertical: 12,
        paddingHorizontal: 30,
        borderRadius: 25,
        marginVertical: 20,
    },
    saveButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});
