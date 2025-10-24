#!/usr/bin/env python3
"""
Bioinformatics Research API Backend Testing Suite
Tests all API endpoints for the bioinformatics research platform
"""

import requests
import json
import sys
from datetime import datetime
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv('/app/frontend/.env')

# Get backend URL from environment
BACKEND_URL = os.getenv('EXPO_PUBLIC_BACKEND_URL', 'https://geneprofiler.preview.emergentagent.com')
API_BASE = f"{BACKEND_URL}/api"

print(f"Testing backend at: {API_BASE}")

class BioinformaticsAPITester:
    def __init__(self):
        self.session = requests.Session()
        self.session.headers.update({
            'Content-Type': 'application/json',
            'Accept': 'application/json'
        })
        self.results = {
            'passed': 0,
            'failed': 0,
            'errors': []
        }
        self.favorite_id = None  # Store favorite ID for deletion test

    def log_result(self, test_name, success, details="", response_data=None):
        """Log test results"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} - {test_name}")
        if details:
            print(f"   Details: {details}")
        if response_data and isinstance(response_data, dict):
            print(f"   Response keys: {list(response_data.keys())}")
        
        if success:
            self.results['passed'] += 1
        else:
            self.results['failed'] += 1
            self.results['errors'].append(f"{test_name}: {details}")
        print()

    def test_health_check(self):
        """Test GET /api/health endpoint"""
        try:
            response = self.session.get(f"{API_BASE}/health", timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                if data.get('status') == 'healthy':
                    self.log_result("Health Check", True, f"Status: {data.get('status')}", data)
                else:
                    self.log_result("Health Check", False, f"Unexpected status: {data.get('status')}")
            else:
                self.log_result("Health Check", False, f"HTTP {response.status_code}: {response.text}")
                
        except Exception as e:
            self.log_result("Health Check", False, f"Exception: {str(e)}")

    def test_gene_search(self):
        """Test POST /api/search/gene endpoint"""
        test_genes = ["BRCA1", "TP53", "EGFR"]
        
        for gene in test_genes:
            try:
                payload = {"query": gene, "database": "all"}
                response = self.session.post(f"{API_BASE}/search/gene", 
                                           json=payload, timeout=30)
                
                if response.status_code == 200:
                    data = response.json()
                    total_count = data.get('total_count', 0)
                    ncbi_results = len(data.get('ncbi', []))
                    kegg_results = len(data.get('kegg', []))
                    
                    if total_count > 0:
                        self.log_result(f"Gene Search - {gene}", True, 
                                      f"Found {total_count} results (NCBI: {ncbi_results}, KEGG: {kegg_results})", data)
                    else:
                        self.log_result(f"Gene Search - {gene}", False, "No results found")
                else:
                    self.log_result(f"Gene Search - {gene}", False, 
                                  f"HTTP {response.status_code}: {response.text}")
                    
            except Exception as e:
                self.log_result(f"Gene Search - {gene}", False, f"Exception: {str(e)}")

    def test_protein_search(self):
        """Test POST /api/search/protein endpoint"""
        test_proteins = ["insulin", "hemoglobin"]
        
        for protein in test_proteins:
            try:
                payload = {"query": protein, "database": "all"}
                response = self.session.post(f"{API_BASE}/search/protein", 
                                           json=payload, timeout=30)
                
                if response.status_code == 200:
                    data = response.json()
                    total_count = data.get('total_count', 0)
                    uniprot_results = len(data.get('uniprot', []))
                    
                    if total_count > 0:
                        self.log_result(f"Protein Search - {protein}", True, 
                                      f"Found {total_count} results (UniProt: {uniprot_results})", data)
                    else:
                        self.log_result(f"Protein Search - {protein}", False, "No results found")
                else:
                    self.log_result(f"Protein Search - {protein}", False, 
                                  f"HTTP {response.status_code}: {response.text}")
                    
            except Exception as e:
                self.log_result(f"Protein Search - {protein}", False, f"Exception: {str(e)}")

    def test_gene_diseases(self):
        """Test GET /api/gene/{gene_name}/diseases endpoint"""
        test_genes = ["BRCA1", "TP53"]
        
        for gene in test_genes:
            try:
                response = self.session.get(f"{API_BASE}/gene/{gene}/diseases", timeout=30)
                
                if response.status_code == 200:
                    data = response.json()
                    disease_count = data.get('count', 0)
                    diseases = data.get('diseases', [])
                    
                    self.log_result(f"Gene Diseases - {gene}", True, 
                                  f"Found {disease_count} disease associations", data)
                else:
                    self.log_result(f"Gene Diseases - {gene}", False, 
                                  f"HTTP {response.status_code}: {response.text}")
                    
            except Exception as e:
                self.log_result(f"Gene Diseases - {gene}", False, f"Exception: {str(e)}")

    def test_ai_analysis(self):
        """Test POST /api/ai/analyze endpoint"""
        test_cases = [
            {
                "data": {"gene": "BRCA1", "type": "tumor_suppressor"},
                "analysis_type": "cancer"
            },
            {
                "data": {"gene": "TP53", "mutations": ["R175H", "R248Q"]},
                "analysis_type": "disease"
            }
        ]
        
        for i, test_case in enumerate(test_cases):
            try:
                response = self.session.post(f"{API_BASE}/ai/analyze", 
                                           json=test_case, timeout=60)
                
                if response.status_code == 200:
                    data = response.json()
                    analysis = data.get('analysis', '')
                    
                    if analysis and len(analysis) > 50:  # Check for meaningful response
                        self.log_result(f"AI Analysis - Case {i+1} ({test_case['analysis_type']})", 
                                      True, f"Analysis length: {len(analysis)} chars", 
                                      {"analysis_preview": analysis[:100] + "..."})
                    else:
                        self.log_result(f"AI Analysis - Case {i+1}", False, 
                                      f"Empty or short analysis: {analysis}")
                else:
                    self.log_result(f"AI Analysis - Case {i+1}", False, 
                                  f"HTTP {response.status_code}: {response.text}")
                    
            except Exception as e:
                self.log_result(f"AI Analysis - Case {i+1}", False, f"Exception: {str(e)}")

    def test_favorites_crud(self):
        """Test favorites CRUD operations"""
        # Test adding a favorite
        try:
            favorite_item = {
                "item_id": "BRCA1_test",
                "item_type": "gene",
                "name": "BRCA1",
                "data": {
                    "description": "Breast cancer gene 1",
                    "chromosome": "17",
                    "function": "DNA repair"
                }
            }
            
            # POST - Add favorite
            response = self.session.post(f"{API_BASE}/favorites", 
                                       json=favorite_item, timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                self.favorite_id = data.get('id')
                self.log_result("Add Favorite", True, f"Added with ID: {self.favorite_id}", data)
            else:
                self.log_result("Add Favorite", False, 
                              f"HTTP {response.status_code}: {response.text}")
                return
                
        except Exception as e:
            self.log_result("Add Favorite", False, f"Exception: {str(e)}")
            return

        # Test getting favorites
        try:
            response = self.session.get(f"{API_BASE}/favorites", timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                favorites_count = data.get('count', 0)
                favorites = data.get('favorites', [])
                
                self.log_result("Get Favorites", True, 
                              f"Retrieved {favorites_count} favorites", data)
            else:
                self.log_result("Get Favorites", False, 
                              f"HTTP {response.status_code}: {response.text}")
                
        except Exception as e:
            self.log_result("Get Favorites", False, f"Exception: {str(e)}")

        # Test deleting a favorite
        if self.favorite_id:
            try:
                response = self.session.delete(f"{API_BASE}/favorites/{self.favorite_id}", 
                                             timeout=10)
                
                if response.status_code == 200:
                    data = response.json()
                    self.log_result("Delete Favorite", True, 
                                  f"Deleted favorite {self.favorite_id}", data)
                else:
                    self.log_result("Delete Favorite", False, 
                                  f"HTTP {response.status_code}: {response.text}")
                    
            except Exception as e:
                self.log_result("Delete Favorite", False, f"Exception: {str(e)}")

    def test_recent_searches(self):
        """Test GET /api/searches/recent endpoint"""
        try:
            response = self.session.get(f"{API_BASE}/searches/recent", timeout=10)
            
            if response.status_code == 200:
                data = response.json()
                search_count = data.get('count', 0)
                searches = data.get('searches', [])
                
                self.log_result("Recent Searches", True, 
                              f"Retrieved {search_count} recent searches", data)
            else:
                self.log_result("Recent Searches", False, 
                              f"HTTP {response.status_code}: {response.text}")
                
        except Exception as e:
            self.log_result("Recent Searches", False, f"Exception: {str(e)}")

    def run_all_tests(self):
        """Run all API tests"""
        print("=" * 60)
        print("BIOINFORMATICS API BACKEND TESTING")
        print("=" * 60)
        print(f"Backend URL: {API_BASE}")
        print(f"Test started at: {datetime.now().isoformat()}")
        print()

        # Run tests in logical order
        self.test_health_check()
        self.test_gene_search()
        self.test_protein_search()
        self.test_gene_diseases()
        self.test_ai_analysis()
        self.test_favorites_crud()
        self.test_recent_searches()

        # Print summary
        print("=" * 60)
        print("TEST SUMMARY")
        print("=" * 60)
        print(f"✅ Passed: {self.results['passed']}")
        print(f"❌ Failed: {self.results['failed']}")
        print(f"Total Tests: {self.results['passed'] + self.results['failed']}")
        
        if self.results['errors']:
            print("\nFAILED TESTS:")
            for error in self.results['errors']:
                print(f"  - {error}")
        
        print(f"\nTest completed at: {datetime.now().isoformat()}")
        
        return self.results['failed'] == 0

if __name__ == "__main__":
    tester = BioinformaticsAPITester()
    success = tester.run_all_tests()
    sys.exit(0 if success else 1)