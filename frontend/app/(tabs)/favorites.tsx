import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';

import { showInterstitialAd } from '@/lib/ads';

const API_URL = Constants.expoConfig?.extra?.backendUrl || 'http://localhost:8001';

export default function FavoritesScreen() {
  const [favorites, setFavorites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchFavorites = async () => {
    try {
      const response = await fetch(`${API_URL}/favorites`);
      const data = await response.json();
      setFavorites(data.favorites || []);
    } catch (error) {
      console.error('Failed to fetch favorites:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      setLoading(true);
      fetchFavorites();
    }, [])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchFavorites();
  };

  const deleteFavorite = async (id: string) => {
    Alert.alert(
      'Delete Favorite',
      'Are you sure you want to remove this from favorites?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await showInterstitialAd();
              await fetch(`${API_URL}/favorites/${id}`, {
                method: 'DELETE',
              });
              setFavorites(favorites.filter((fav) => fav._id !== id));
            } catch {
              Alert.alert('Error', 'Failed to delete favorite');
            }
          },
        },
      ]
    );
  };

  const renderFavoriteCard = (favorite: any) => {
    const isGene = favorite.item_type === 'gene';
    const icon = isGene ? 'git-branch' : 'flask';
    const color = isGene ? '#4C51BF' : '#D53F8C';

    return (
      <View key={favorite._id} style={styles.favoriteCard}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconContainer, { backgroundColor: color + '20' }]}>
            <Ionicons name={icon} size={24} color={color} />
          </View>
          <View style={styles.cardContent}>
            <Text style={styles.favoriteName}>{favorite.name}</Text>
            <Text style={styles.favoriteType}>
              {isGene ? 'Gene' : 'Protein'}
            </Text>
            {favorite.data?.organism && (
              <View style={styles.infoRow}>
                <Ionicons name="information-circle-outline" size={14} color="#718096" />
                <Text style={styles.infoText}>
                  {favorite.data.organism}
                </Text>
              </View>
            )}
          </View>
          <TouchableOpacity
            onPress={() => deleteFavorite(favorite._id)}
            style={styles.deleteButton}
          >
            <Ionicons name="trash-outline" size={20} color="#E53E3E" />
          </TouchableOpacity>
        </View>

        {favorite.data?.description && (
          <Text style={styles.description} numberOfLines={2}>
            {favorite.data.description}
          </Text>
        )}

        {favorite.data?.summary && (
          <Text style={styles.description} numberOfLines={2}>
            {favorite.data.summary}
          </Text>
        )}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4C51BF" />
          <Text style={styles.loadingText}>Loading favorites...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <View style={styles.content}>
          <Text style={styles.title}>Saved Items</Text>
          <Text style={styles.subtitle}>
            Your favorite genes and proteins
          </Text>

          {favorites.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="heart-outline" size={64} color="#CBD5E0" />
              <Text style={styles.emptyStateTitle}>No saved items yet</Text>
              <Text style={styles.emptyStateText}>
                Save genes and proteins from search results to access them here
              </Text>
            </View>
          ) : (
            <View style={styles.favoritesList}>
              <Text style={styles.countText}>
                {favorites.length} saved {favorites.length === 1 ? 'item' : 'items'}
              </Text>
              {favorites.map(renderFavoriteCard)}
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7FAFC',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#718096',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1A202C',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#718096',
    marginBottom: 24,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 64,
    paddingHorizontal: 32,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#2D3748',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    color: '#718096',
    textAlign: 'center',
    lineHeight: 20,
  },
  favoritesList: {
    marginTop: 8,
  },
  countText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#4A5568',
    marginBottom: 12,
  },
  favoriteCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  cardContent: {
    flex: 1,
  },
  favoriteName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A202C',
    marginBottom: 4,
  },
  favoriteType: {
    fontSize: 12,
    color: '#4C51BF',
    fontWeight: '500',
    marginBottom: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  infoText: {
    fontSize: 12,
    color: '#718096',
    marginLeft: 4,
  },
  deleteButton: {
    padding: 4,
  },
  description: {
    fontSize: 14,
    color: '#4A5568',
    lineHeight: 20,
  },
});