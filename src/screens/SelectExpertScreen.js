import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import axios from 'axios';
import { useAuth } from '../context/AuthProvider';

const SelectExpertScreen = ({ navigation }) => {
  const { user } = useAuth();
  const [experts, setExperts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadAvailableExperts();
  }, []);

  const loadAvailableExperts = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/chat/available-users');
      setExperts(response.data.users);
    } catch (error) {
      console.error('Error loading experts:', error);
      Alert.alert('Error', 'Failed to load available experts');
    } finally {
      setLoading(false);
    }
  };

  const startChat = async (expert) => {
    try {
      const response = await axios.post('/chat/rooms', {
        participantId: expert._id,
      });

      const room = response.data.room;
      navigation.navigate('Chat', {
        roomId: room._id,
        expertId: expert._id,
        expertName: expert.fullname,
      });
    } catch (error) {
      console.error('Error starting chat:', error);
      Alert.alert('Error', 'Failed to start chat');
    }
  };

  const filteredExperts = experts.filter(expert =>
    expert.fullname.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderExpertItem = ({ item }) => (
    <TouchableOpacity 
      style={styles.expertItem}
      onPress={() => startChat(item)}
    >
      <View style={styles.avatarContainer}>
        <Ionicons name="person-circle" size={50} color="#4CD08D" />
      </View>
      
      <View style={styles.expertContent}>
        <Text style={styles.expertName}>{item.fullname}</Text>
        <Text style={styles.expertEmail}>{item.email}</Text>
        <Text style={styles.expertStatus}>
          {item.status === 'Active' ? 'Online' : 'Offline'}
        </Text>
      </View>
      
      <Ionicons name="chatbubble-outline" size={24} color="#4CD08D" />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity 
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={24} color="#4CD08D" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Select Expert</Text>
        <View style={styles.headerRight} />
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#999" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search experts..."
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {filteredExperts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="people-outline" size={80} color="#ccc" />
          <Text style={styles.emptyTitle}>
            {searchQuery ? 'No experts found' : 'No experts available'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {searchQuery 
              ? 'Try adjusting your search' 
              : 'Contact your nutrition expert to get started'
            }
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredExperts}
          renderItem={renderExpertItem}
          keyExtractor={(item) => item._id}
          style={styles.expertsList}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
  },
  headerRight: {
    width: 40,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 16,
  },
  expertsList: {
    flex: 1,
  },
  expertItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  avatarContainer: {
    marginRight: 12,
  },
  expertContent: {
    flex: 1,
  },
  expertName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  expertEmail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  expertStatus: {
    fontSize: 12,
    color: '#4CD08D',
    fontWeight: '500',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 22,
  },
});

export default SelectExpertScreen;

