import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';

import { showInterstitialAd } from '@/lib/ads';

const API_URL = Constants.expoConfig?.extra?.backendUrl || 'http://localhost:8001';

export default function SearchScreen() {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchType, setSearchType] = useState<'gene' | 'protein'>('gene');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<any>(null);

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      Alert.alert('Error', 'Please enter a search query');
      return;
    }

    await showInterstitialAd();

    setLoading(true);
    try {
      const endpoint = searchType === 'gene' ? '/search/gene' : '/search/protein';
      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: searchQuery }),
      });

      const data = await response.json();
      setResults(data);
    } catch (error) {
      Alert.alert('Error', 'Failed to search. Please try again.');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const addToFavorites = async (item: any, type: string) => {
    try {
      await fetch(`${API_URL}/favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          item_id: item.id,
          item_type: type,
          name: item.name || item.description,
          data: item,
        }),
      });
      Alert.alert('Success', 'Added to favorites!');
    } catch {
      Alert.alert('Error', 'Failed to add to favorites');
    }
  };

  const openURL = async (url: string) => {
    if (url) {
      try {
        const supported = await Linking.canOpenURL(url);
        if (supported) {
          await Linking.openURL(url);
        } else {
          Alert.alert('Error', 'Cannot open this URL');
        }
      } catch {
        Alert.alert('Error', 'Failed to open URL');
      }
    }
  };

  const renderResultCard = (item: any, source: string) => (
    <TouchableOpacity
      key={`${source}-${item.id}`}
      style={styles.resultCard}
      onPress={() => item.url && openURL(item.url)}
      activeOpacity={item.url ? 0.7 : 1}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <View style={styles.titleRow}>
            <Text style={styles.resultTitle}>{item.name || item.description}</Text>
            {item.url && (
              <Ionicons name="open-outline" size={16} color="#4C51BF" style={styles.linkIcon} />
            )}
          </View>
          <Text style={styles.resultSource}>{item.source || source}</Text>
        </View>
        <TouchableOpacity
          onPress={() => addToFavorites(item, searchType)}
          style={styles.favoriteButton}
        >
          <Ionicons name="heart-outline" size={24} color="#E53E3E" />
        </TouchableOpacity>
      </View>

      {item.organism && (
        <View style={styles.infoRow}>
          <Ionicons name="flask" size={16} color="#4A5568" />
          <Text style={styles.infoText}>Organism: {item.organism}</Text>
        </View>
      )}

      {item.chromosome && (
        <View style={styles.infoRow}>
          <Ionicons name="git-branch" size={16} color="#4A5568" />
          <Text style={styles.infoText}>Chromosome: {item.chromosome}</Text>
        </View>
      )}

      {item.gene_names && (
        <View style={styles.infoRow}>
          <Ionicons name="list" size={16} color="#4A5568" />
          <Text style={styles.infoText}>Genes: {item.gene_names}</Text>
        </View>
      )}

      {item.length && (
        <View style={styles.infoRow}>
          <Ionicons name="resize" size={16} color="#4A5568" />
          <Text style={styles.infoText}>Length: {item.length} aa</Text>
        </View>
      )}

      {(item.summary || item.function) && (
        <Text style={styles.description} numberOfLines={3}>
          {item.summary || item.function || item.description}
        </Text>
      )}
      
      {item.url && (
        <View style={styles.viewMoreContainer}>
          <Text style={styles.viewMoreText}>Tap to view in database</Text>
          <Ionicons name="arrow-forward" size={14} color="#4C51BF" />
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
          <Text style={styles.title}>Bioinformatics Search</Text>
          <Text style={styles.subtitle}>Search across multiple databases</Text>

          {/* Search Type Selector */}
          <View style={styles.typeSelector}>
            <TouchableOpacity
              style={[
                styles.typeButton,
                searchType === 'gene' && styles.typeButtonActive,
              ]}
              onPress={() => setSearchType('gene')}
            >
              <Text
                style={[
                  styles.typeButtonText,
                  searchType === 'gene' && styles.typeButtonTextActive,
                ]}
              >
                Gene
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.typeButton,
                searchType === 'protein' && styles.typeButtonActive,
              ]}
              onPress={() => setSearchType('protein')}
            >
              <Text
                style={[
                  styles.typeButtonText,
                  searchType === 'protein' && styles.typeButtonTextActive,
                ]}
              >
                Protein
              </Text>
            </TouchableOpacity>
          </View>

          {/* Search Input */}
          <View style={styles.searchContainer}>
            <Ionicons
              name="search"
              size={20}
              color="#A0AEC0"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder={`Enter ${searchType} name...`}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSearch}
            />
          </View>

          <TouchableOpacity
            style={styles.searchButton}
            onPress={handleSearch}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.searchButtonText}>Search</Text>
            )}
          </TouchableOpacity>

          {/* Results */}
          {results && (
            <View style={styles.resultsContainer}>
              <Text style={styles.resultsHeader}>
                Found {results.total_count} results for &quot;{results.query}&quot;
              </Text>

              {searchType === 'gene' ? (
                <>
                  {results.ncbi?.length > 0 && (
                    <View style={styles.sourceSection}>
                      <Text style={styles.sourceHeader}>NCBI Gene Database</Text>
                      {results.ncbi.map((item: any) => renderResultCard(item, 'NCBI'))}
                    </View>
                  )}

                  {results.kegg?.length > 0 && (
                    <View style={styles.sourceSection}>
                      <Text style={styles.sourceHeader}>KEGG Database</Text>
                      {results.kegg.map((item: any) => renderResultCard(item, 'KEGG'))}
                    </View>
                  )}
                </>
              ) : (
                <>
                  {results.uniprot?.length > 0 && (
                    <View style={styles.sourceSection}>
                      <Text style={styles.sourceHeader}>UniProt Database</Text>
                      {results.uniprot.map((item: any) =>
                        renderResultCard(item, 'UniProt')
                      )}
                    </View>
                  )}
                </>
              )}

              {results.total_count === 0 && (
                <View style={styles.noResults}>
                  <Ionicons name="search-outline" size={48} color="#CBD5E0" />
                  <Text style={styles.noResultsText}>No results found</Text>
                </View>
              )}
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
  typeSelector: {
    flexDirection: 'row',
    marginBottom: 16,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    padding: 4,
  },
  typeButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 6,
  },
  typeButtonActive: {
    backgroundColor: '#4C51BF',
  },
  typeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4A5568',
  },
  typeButtonTextActive: {
    color: '#fff',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
    color: '#1A202C',
  },
  searchButton: {
    backgroundColor: '#4C51BF',
    paddingVertical: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 24,
  },
  searchButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resultsContainer: {
    marginTop: 8,
  },
  resultsHeader: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1A202C',
    marginBottom: 16,
  },
  sourceSection: {
    marginBottom: 24,
  },
  sourceHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4C51BF',
    marginBottom: 12,
  },
  resultCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  cardHeaderLeft: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  linkIcon: {
    marginLeft: 6,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A202C',
    marginBottom: 4,
  },
  resultSource: {
    fontSize: 12,
    color: '#4C51BF',
    fontWeight: '500',
  },
  favoriteButton: {
    padding: 4,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  infoText: {
    fontSize: 14,
    color: '#4A5568',
    marginLeft: 8,
  },
  description: {
    fontSize: 14,
    color: '#718096',
    marginTop: 8,
    lineHeight: 20,
  },
  noResults: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  noResultsText: {
    fontSize: 16,
    color: '#A0AEC0',
    marginTop: 16,
  },
  viewMoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  viewMoreText: {
    fontSize: 13,
    color: '#4C51BF',
    fontWeight: '500',
    marginRight: 4,
  },
});