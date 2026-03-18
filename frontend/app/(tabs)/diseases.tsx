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

export default function DiseasesScreen() {
  const [geneName, setGeneName] = useState('');
  const [loading, setLoading] = useState(false);
  const [diseases, setDiseases] = useState<any[]>([]);
  const [aiAnalysis, setAiAnalysis] = useState<string>('');
  const [analyzingAI, setAnalyzingAI] = useState(false);

  const searchDiseases = async () => {
    if (!geneName.trim()) {
      Alert.alert('Error', 'Please enter a gene name');
      return;
    }

    await showInterstitialAd();

    setLoading(true);
    setDiseases([]);
    setAiAnalysis('');

    try {
      const response = await fetch(
        `${API_URL}/gene/${encodeURIComponent(geneName)}/diseases`
      );
      const data = await response.json();
      setDiseases(data.diseases || []);
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch disease data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const getAIAnalysis = async () => {
    if (diseases.length === 0) {
      Alert.alert('Error', 'Search for diseases first');
      return;
    }

    await showInterstitialAd();

    setAnalyzingAI(true);
    try {
      const response = await fetch(`${API_URL}/ai/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          data: {
            gene: geneName,
            diseases: diseases,
          },
          analysis_type: 'disease',
        }),
      });
      const data = await response.json();
      setAiAnalysis(data.analysis);
    } catch (error) {
      Alert.alert('Error', 'Failed to get AI analysis');
      console.error(error);
    } finally {
      setAnalyzingAI(false);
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

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView style={styles.scrollView}>
        <View style={styles.content}>
          <Text style={styles.title}>Disease Associations</Text>
          <Text style={styles.subtitle}>
            Explore disease relationships with genes
          </Text>

          <View style={styles.searchContainer}>
            <Ionicons
              name="git-branch"
              size={20}
              color="#A0AEC0"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Enter gene name (e.g., BRCA1, TP53)..."
              value={geneName}
              onChangeText={setGeneName}
              onSubmitEditing={searchDiseases}
            />
          </View>

          <TouchableOpacity
            style={styles.searchButton}
            onPress={searchDiseases}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.searchButtonText}>Search Diseases</Text>
            )}
          </TouchableOpacity>

          {diseases.length > 0 && (
            <>
              <View style={styles.resultsHeader}>
                <Text style={styles.resultsTitle}>
                  {diseases.length} disease(s) found for {geneName}
                </Text>
                <TouchableOpacity
                  style={styles.aiButton}
                  onPress={getAIAnalysis}
                  disabled={analyzingAI}
                >
                  {analyzingAI ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="sparkles" size={16} color="#fff" />
                      <Text style={styles.aiButtonText}>Deeper Analysis</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {aiAnalysis !== '' && (
                <View style={styles.aiAnalysisCard}>
                  <View style={styles.aiHeader}>
                    <Ionicons name="sparkles" size={20} color="#8B5CF6" />
                    <Text style={styles.aiHeaderText}>AI-Powered Analysis</Text>
                  </View>
                  <Text style={styles.aiAnalysisText}>{aiAnalysis}</Text>
                </View>
              )}

              <View style={styles.diseasesList}>
                {diseases.map((disease, index) => (
                  <TouchableOpacity
                    key={index}
                    style={styles.diseaseCard}
                    onPress={() => disease.url && openURL(disease.url)}
                    activeOpacity={disease.url ? 0.7 : 1}
                  >
                    <View style={styles.diseaseHeader}>
                      <Ionicons name="medical" size={20} color="#E53E3E" />
                      <Text style={styles.diseaseId}>{disease.id}</Text>
                      {disease.url && (
                        <Ionicons name="open-outline" size={16} color="#4C51BF" style={styles.linkIconDisease} />
                      )}
                    </View>
                    <Text style={styles.diseaseName}>{disease.name}</Text>
                    <View style={styles.sourceTag}>
                      <Text style={styles.sourceTagText}>{disease.source}</Text>
                    </View>
                    {disease.url && (
                      <Text style={styles.tapToViewText}>Tap to view details</Text>
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {!loading && diseases.length === 0 && geneName && (
            <View style={styles.noResults}>
              <Ionicons name="information-circle-outline" size={48} color="#CBD5E0" />
              <Text style={styles.noResultsText}>
                No disease associations found for this gene
              </Text>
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
    backgroundColor: '#E53E3E',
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
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  resultsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A202C',
    flex: 1,
  },
  aiButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#8B5CF6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    gap: 4,
  },
  aiButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  aiAnalysisCard: {
    backgroundColor: '#F5F3FF',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  aiHeaderText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#8B5CF6',
    marginLeft: 8,
  },
  aiAnalysisText: {
    fontSize: 14,
    color: '#2D3748',
    lineHeight: 22,
  },
  diseasesList: {
    marginTop: 8,
  },
  diseaseCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  diseaseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  diseaseId: {
    fontSize: 12,
    color: '#718096',
    marginLeft: 8,
    fontWeight: '500',
  },
  diseaseName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1A202C',
    marginBottom: 8,
  },
  sourceTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#FED7D7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  sourceTagText: {
    fontSize: 12,
    color: '#E53E3E',
    fontWeight: '500',
  },
  linkIconDisease: {
    marginLeft: 'auto',
  },
  tapToViewText: {
    fontSize: 12,
    color: '#4C51BF',
    fontWeight: '500',
    marginTop: 8,
    textAlign: 'center',
  },
  noResults: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  noResultsText: {
    fontSize: 16,
    color: '#A0AEC0',
    marginTop: 16,
    textAlign: 'center',
  },
});