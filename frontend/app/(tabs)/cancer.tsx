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

export default function CancerScreen() {
  const [geneName, setGeneName] = useState('');
  const [loading, setLoading] = useState(false);
  const [geneData, setGeneData] = useState<any>(null);
  const [cancerAnalysis, setCancerAnalysis] = useState<string>('');
  const [analyzingAI, setAnalyzingAI] = useState(false);
  const [tcgaExpression, setTcgaExpression] = useState<any[]>([]);
  const [loadingTcga, setLoadingTcga] = useState(false);

  const searchGene = async () => {
    if (!geneName.trim()) {
      Alert.alert('Error', 'Please enter a gene name');
      return;
    }

    await showInterstitialAd();

    setLoading(true);
    setGeneData(null);
    setCancerAnalysis('');
    setTcgaExpression([]);

    try {
      // Search for the gene first
      const response = await fetch(`${API_URL}/search/gene`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ query: geneName }),
      });
      const data = await response.json();

      if (data.total_count > 0) {
        // Get the first result
        const firstResult = data.ncbi?.[0] || data.kegg?.[0];
        setGeneData(firstResult);
        
        // Fetch TCGA expression data
        setLoadingTcga(true);
        try {
          const tcgaResponse = await fetch(
            `${API_URL}/gene/${encodeURIComponent(geneName)}/tcga-expression`
          );
          const tcgaData = await tcgaResponse.json();
          setTcgaExpression(tcgaData.expression_data || []);
        } catch (error) {
          console.error('TCGA fetch error:', error);
        } finally {
          setLoadingTcga(false);
        }
      } else {
        Alert.alert('Not Found', 'Gene not found in databases');
      }
    } catch (error) {
      Alert.alert('Error', 'Failed to fetch gene data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const getCancerAnalysis = async () => {
    if (!geneData) {
      Alert.alert('Error', 'Search for a gene first');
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
          data: geneData,
          analysis_type: 'cancer',
        }),
      });
      const data = await response.json();
      setCancerAnalysis(data.analysis);
    } catch (error) {
      Alert.alert('Error', 'Failed to get cancer analysis');
      console.error(error);
    } finally {
      setAnalyzingAI(false);
    }
  };

  const openTCGAUrl = async (url: string) => {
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
          <Text style={styles.title}>Cancer Implications</Text>
          <Text style={styles.subtitle}>
            Analyze cancer-related gene effects
          </Text>

          <View style={styles.infoBox}>
            <Ionicons name="information-circle" size={20} color="#4299E1" />
            <Text style={styles.infoText}>
              Enter a gene to analyze its role in cancer development, including
              overexpression and underexpression effects.
            </Text>
          </View>

          <View style={styles.searchContainer}>
            <Ionicons
              name="git-branch"
              size={20}
              color="#A0AEC0"
              style={styles.searchIcon}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Enter gene name (e.g., BRCA1, TP53, MYC)..."
              value={geneName}
              onChangeText={setGeneName}
              onSubmitEditing={searchGene}
            />
          </View>

          <TouchableOpacity
            style={styles.searchButton}
            onPress={searchGene}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.searchButtonText}>Analyze Gene</Text>
            )}
          </TouchableOpacity>

          {geneData && (
            <>
              <View style={styles.geneCard}>
                <View style={styles.geneHeader}>
                  <View>
                    <Text style={styles.geneName}>{geneData.name}</Text>
                    <Text style={styles.geneDescription}>
                      {geneData.description}
                    </Text>
                  </View>
                </View>

                {geneData.organism && (
                  <View style={styles.infoRow}>
                    <Ionicons name="flask" size={16} color="#4A5568" />
                    <Text style={styles.infoRowText}>
                      Organism: {geneData.organism}
                    </Text>
                  </View>
                )}

                {geneData.chromosome && (
                  <View style={styles.infoRow}>
                    <Ionicons name="git-branch" size={16} color="#4A5568" />
                    <Text style={styles.infoRowText}>
                      Chromosome: {geneData.chromosome}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.analyzeButton}
                  onPress={getCancerAnalysis}
                  disabled={analyzingAI}
                >
                  {analyzingAI ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="sparkles" size={18} color="#fff" />
                      <Text style={styles.analyzeButtonText}>
                        Get Cancer Analysis
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {/* TCGA Expression Data */}
              {tcgaExpression.length > 0 && (
                <View style={styles.tcgaSection}>
                  <View style={styles.tcgaHeader}>
                    <Ionicons name="bar-chart" size={22} color="#D53F8C" />
                    <Text style={styles.tcgaHeaderText}>
                      TCGA Expression Analysis
                    </Text>
                  </View>
                  <Text style={styles.tcgaSubheader}>
                    Expression levels across cancer types (The Cancer Genome Atlas)
                  </Text>

                  {loadingTcga ? (
                    <ActivityIndicator size="small" color="#D53F8C" style={styles.tcgaLoader} />
                  ) : (
                    <View style={styles.tcgaList}>
                      {tcgaExpression.map((item, index) => {
                        const isOverexpressed = item.expression === 'overexpressed';
                        const isUnderexpressed = item.expression === 'underexpressed';
                        const isNormal = item.expression === 'normal';
                        const isUnavailable = item.expression === 'data_unavailable';

                        return (
                          <TouchableOpacity
                            key={index}
                            style={styles.tcgaCard}
                            onPress={() => item.url && openTCGAUrl(item.url)}
                            activeOpacity={item.url ? 0.7 : 1}
                          >
                            <View style={styles.tcgaCardHeader}>
                              <Text style={styles.cancerType}>{item.cancer}</Text>
                              <Text style={styles.cancerAbbr}>({item.abbr})</Text>
                              {item.url && (
                                <Ionicons
                                  name="open-outline"
                                  size={16}
                                  color="#D53F8C"
                                  style={styles.linkIcon}
                                />
                              )}
                            </View>

                            {!isUnavailable ? (
                              <>
                                <View style={styles.expressionRow}>
                                  <View
                                    style={[
                                      styles.expressionBadge,
                                      isOverexpressed && styles.expressionOverBadge,
                                      isUnderexpressed && styles.expressionUnderBadge,
                                      isNormal && styles.expressionNormalBadge,
                                    ]}
                                  >
                                    <Ionicons
                                      name={
                                        isOverexpressed
                                          ? 'trending-up'
                                          : isUnderexpressed
                                          ? 'trending-down'
                                          : 'remove'
                                      }
                                      size={16}
                                      color={
                                        isOverexpressed
                                          ? '#E53E3E'
                                          : isUnderexpressed
                                          ? '#3182CE'
                                          : '#718096'
                                      }
                                    />
                                    <Text
                                      style={[
                                        styles.expressionText,
                                        isOverexpressed && styles.expressionOverText,
                                        isUnderexpressed && styles.expressionUnderText,
                                      ]}
                                    >
                                      {item.expression.toUpperCase()}
                                    </Text>
                                  </View>
                                  <View style={styles.levelBadge}>
                                    <Text style={styles.levelText}>{item.level}</Text>
                                  </View>
                                </View>

                                <Text style={styles.significance}>
                                  {item.significance}
                                </Text>

                                {item.url && (
                                  <Text style={styles.tapToViewTCGA}>
                                    Tap to view in cBioPortal
                                  </Text>
                                )}
                              </>
                            ) : (
                              <Text style={styles.unavailableText}>
                                {item.significance}
                              </Text>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>
              )}

              {cancerAnalysis !== '' && (
                <View style={styles.analysisCard}>
                  <View style={styles.analysisHeader}>
                    <Ionicons name="analytics" size={24} color="#D53F8C" />
                    <Text style={styles.analysisHeaderText}>
                      Cancer Analysis Report
                    </Text>
                  </View>

                  <View style={styles.analysisContent}>
                    <Text style={styles.analysisText}>{cancerAnalysis}</Text>
                  </View>

                  <View style={styles.disclaimerBox}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={16}
                      color="#E53E3E"
                    />
                    <Text style={styles.disclaimerText}>
                      This is AI-generated analysis for research purposes only.
                      Consult scientific literature for detailed information.
                    </Text>
                  </View>
                </View>
              )}
            </>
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
    marginBottom: 16,
  },
  infoBox: {
    flexDirection: 'row',
    backgroundColor: '#EBF8FF',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#BEE3F8',
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#2C5282',
    marginLeft: 8,
    lineHeight: 18,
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
    backgroundColor: '#D53F8C',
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
  geneCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  geneHeader: {
    marginBottom: 12,
  },
  geneName: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1A202C',
    marginBottom: 4,
  },
  geneDescription: {
    fontSize: 14,
    color: '#718096',
    lineHeight: 20,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoRowText: {
    fontSize: 14,
    color: '#4A5568',
    marginLeft: 8,
  },
  analyzeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#8B5CF6',
    paddingVertical: 12,
    borderRadius: 6,
    marginTop: 12,
  },
  analyzeButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 8,
  },
  analysisCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FBB6CE',
  },
  analysisHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#FED7E2',
  },
  analysisHeaderText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#D53F8C',
    marginLeft: 8,
  },
  analysisContent: {
    marginBottom: 16,
  },
  analysisText: {
    fontSize: 14,
    color: '#2D3748',
    lineHeight: 22,
  },
  disclaimerBox: {
    flexDirection: 'row',
    backgroundColor: '#FFF5F5',
    padding: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FED7D7',
  },
  disclaimerText: {
    flex: 1,
    fontSize: 12,
    color: '#C53030',
    marginLeft: 8,
    lineHeight: 16,
  },
  tcgaSection: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#FBB6CE',
  },
  tcgaHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  tcgaHeaderText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#D53F8C',
    marginLeft: 8,
  },
  tcgaSubheader: {
    fontSize: 13,
    color: '#718096',
    marginBottom: 16,
    lineHeight: 18,
  },
  tcgaLoader: {
    marginVertical: 20,
  },
  tcgaList: {
    gap: 12,
  },
  tcgaCard: {
    backgroundColor: '#FFF5F7',
    borderRadius: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FED7E2',
  },
  tcgaCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  linkIcon: {
    marginLeft: 'auto',
  },
  cancerType: {
    fontSize: 15,
    fontWeight: '600',
    color: '#2D3748',
  },
  cancerAbbr: {
    fontSize: 13,
    color: '#718096',
    marginLeft: 6,
  },
  expressionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 8,
  },
  expressionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    gap: 6,
  },
  expressionOverBadge: {
    backgroundColor: '#FED7D7',
  },
  expressionUnderBadge: {
    backgroundColor: '#BEE3F8',
  },
  expressionNormalBadge: {
    backgroundColor: '#E2E8F0',
  },
  expressionText: {
    fontSize: 12,
    fontWeight: '600',
  },
  expressionOverText: {
    color: '#E53E3E',
  },
  expressionUnderText: {
    color: '#3182CE',
  },
  levelBadge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#F7FAFC',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  levelText: {
    fontSize: 12,
    color: '#4A5568',
    fontWeight: '500',
  },
  significance: {
    fontSize: 13,
    color: '#4A5568',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  unavailableText: {
    fontSize: 13,
    color: '#718096',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  tapToViewTCGA: {
    fontSize: 12,
    color: '#D53F8C',
    fontWeight: '500',
    marginTop: 8,
    textAlign: 'center',
  },
});