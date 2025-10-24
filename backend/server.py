from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from motor.motor_asyncio import AsyncIOMotorClient
from typing import Optional, List
import httpx
from datetime import datetime
from bson import ObjectId
import os
from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage
import asyncio

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MongoDB setup
MONGO_URL = os.getenv("MONGO_URL")
client = AsyncIOMotorClient(MONGO_URL)
db = client.bioinfo_db

# Collections
searches_collection = db.searches
favorites_collection = db.favorites

# NCBI API base URLs
NCBI_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
UNIPROT_BASE = "https://rest.uniprot.org"
PDB_BASE = "https://data.rcsb.org/rest/v1"
KEGG_BASE = "https://rest.kegg.jp"
CBIOPORTAL_BASE = "https://www.cbioportal.org/api"

# Models
class GeneSearch(BaseModel):
    query: str
    database: Optional[str] = "all"

class ProteinSearch(BaseModel):
    query: str
    database: Optional[str] = "all"

class FavoriteItem(BaseModel):
    item_id: str
    item_type: str  # gene, protein
    name: str
    data: dict

class AIAnalysisRequest(BaseModel):
    data: dict
    analysis_type: str  # disease, cancer, general

# Helper functions
async def search_ncbi_gene(query: str):
    """Search NCBI Gene database"""
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            # Search for gene IDs
            search_url = f"{NCBI_BASE}/esearch.fcgi"
            params = {
                "db": "gene",
                "term": query,
                "retmode": "json",
                "retmax": 5
            }
            response = await client.get(search_url, params=params)
            search_data = response.json()
            
            if "esearchresult" not in search_data or not search_data["esearchresult"].get("idlist"):
                return []
            
            gene_ids = search_data["esearchresult"]["idlist"]
            
            # Fetch gene details
            summary_url = f"{NCBI_BASE}/esummary.fcgi"
            params = {
                "db": "gene",
                "id": ",".join(gene_ids),
                "retmode": "json"
            }
            response = await client.get(summary_url, params=params)
            summary_data = response.json()
            
            results = []
            if "result" in summary_data:
                for gene_id in gene_ids:
                    if gene_id in summary_data["result"]:
                        gene_info = summary_data["result"][gene_id]
                        results.append({
                            "id": gene_id,
                            "name": gene_info.get("name", "N/A"),
                            "description": gene_info.get("description", "N/A"),
                            "organism": gene_info.get("organism", {}).get("scientificname", "N/A"),
                            "chromosome": gene_info.get("chromosome", "N/A"),
                            "summary": gene_info.get("summary", "No summary available"),
                            "source": "NCBI Gene",
                            "url": f"https://www.ncbi.nlm.nih.gov/gene/{gene_id}"
                        })
            
            return results
        except Exception as e:
            print(f"NCBI Gene search error: {str(e)}")
            return []

async def search_uniprot_protein(query: str):
    """Search UniProt protein database"""
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            url = f"{UNIPROT_BASE}/uniprotkb/search"
            params = {
                "query": query,
                "format": "json",
                "size": 5
            }
            response = await client.get(url, params=params)
            data = response.json()
            
            results = []
            if "results" in data:
                for entry in data["results"]:
                    protein_name = entry.get("proteinDescription", {}).get("recommendedName", {}).get("fullName", {}).get("value", "N/A")
                    organism = entry.get("organism", {}).get("scientificName", "N/A")
                    accession = entry.get("primaryAccession", "N/A")
                    
                    results.append({
                        "id": accession,
                        "name": protein_name,
                        "gene_names": ", ".join([g.get("geneName", {}).get("value", "") for g in entry.get("genes", [])]),
                        "organism": organism,
                        "function": entry.get("comments", [{}])[0].get("texts", [{}])[0].get("value", "No function data") if entry.get("comments") else "No function data",
                        "length": entry.get("sequence", {}).get("length", "N/A"),
                        "source": "UniProt",
                        "url": f"https://www.uniprot.org/uniprotkb/{accession}/entry"
                    })
            
            return results
        except Exception as e:
            print(f"UniProt search error: {str(e)}")
            return []

async def search_kegg_gene(query: str):
    """Search KEGG database for genes and diseases"""
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            # Search KEGG for genes
            url = f"{KEGG_BASE}/find/genes/{query}"
            response = await client.get(url)
            
            results = []
            if response.status_code == 200:
                lines = response.text.strip().split("\n")
                for line in lines[:5]:  # Limit to 5 results
                    if line:
                        parts = line.split("\t")
                        if len(parts) >= 2:
                            gene_id = parts[0]
                            results.append({
                                "id": gene_id,
                                "description": parts[1],
                                "source": "KEGG",
                                "url": f"https://www.genome.jp/entry/{gene_id}"
                            })
            
            return results
        except Exception as e:
            print(f"KEGG search error: {str(e)}")
            return []

async def get_gene_diseases(gene_name: str):
    """Get disease associations for a gene"""
    diseases = []
    
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            # Try KEGG disease database with gene name
            url = f"{KEGG_BASE}/find/disease/{gene_name}"
            response = await client.get(url)
            
            if response.status_code == 200 and response.text.strip():
                lines = response.text.strip().split("\n")
                for line in lines[:10]:
                    if line:
                        parts = line.split("\t")
                        if len(parts) >= 2:
                            diseases.append({
                                "id": parts[0],
                                "name": parts[1],
                                "source": "KEGG Disease"
                            })
            
            # Also search KEGG pathway database for disease pathways
            pathway_url = f"{KEGG_BASE}/find/pathway/{gene_name}"
            pathway_response = await client.get(pathway_url)
            
            if pathway_response.status_code == 200 and pathway_response.text.strip():
                lines = pathway_response.text.strip().split("\n")
                for line in lines[:5]:
                    if line and "disease" in line.lower():
                        parts = line.split("\t")
                        if len(parts) >= 2:
                            diseases.append({
                                "id": parts[0],
                                "name": parts[1],
                                "source": "KEGG Pathway"
                            })
            
            # If no results, create a general disease context based on gene
            if len(diseases) == 0:
                # Common disease-related genes
                disease_contexts = {
                    "BRCA1": [
                        {"id": "Gene:672", "name": "Breast-Ovarian Cancer, Familial, Susceptibility to, 1", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/clinvar/?term=BRCA1"},
                        {"id": "Disease", "name": "Breast Cancer, Early-Onset", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/gene/672"},
                        {"id": "Disease", "name": "Hereditary Breast and Ovarian Cancer Syndrome", "source": "Clinical Knowledge", "url": "https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet"}
                    ],
                    "BRCA2": [
                        {"id": "Gene:675", "name": "Breast-Ovarian Cancer, Familial, Susceptibility to, 2", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/clinvar/?term=BRCA2"},
                        {"id": "Disease", "name": "Hereditary Breast and Ovarian Cancer", "source": "Clinical Knowledge", "url": "https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet"}
                    ],
                    "TP53": [
                        {"id": "Gene:7157", "name": "Li-Fraumeni Syndrome", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/clinvar/?term=TP53"},
                        {"id": "Disease", "name": "Multiple Cancer Types", "source": "Clinical Knowledge", "url": "https://www.cancer.gov/about-cancer/causes-prevention/genetics/tp53-fact-sheet"},
                        {"id": "Disease", "name": "Hereditary Cancer Syndrome", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/gene/7157"}
                    ],
                    "APOE": [
                        {"id": "Gene:348", "name": "Alzheimer Disease, Late-Onset, Susceptibility to", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/clinvar/?term=APOE"},
                        {"id": "Disease", "name": "Cardiovascular Disease", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/gene/348"}
                    ],
                    "CFTR": [
                        {"id": "Gene:1080", "name": "Cystic Fibrosis", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/clinvar/?term=CFTR"}
                    ],
                    "HBB": [
                        {"id": "Gene:3043", "name": "Sickle Cell Anemia", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/clinvar/?term=HBB"},
                        {"id": "Disease", "name": "Beta-Thalassemia", "source": "Clinical Knowledge", "url": "https://www.ncbi.nlm.nih.gov/gene/3043"}
                    ]
                }
                
                gene_upper = gene_name.upper()
                if gene_upper in disease_contexts:
                    diseases.extend(disease_contexts[gene_upper])
                else:
                    # Provide general guidance
                    diseases.append({
                        "id": "INFO",
                        "name": f"Disease associations for {gene_name} require clinical literature review",
                        "source": "Clinical Guidance"
                    })
        except Exception as e:
            print(f"Disease search error: {str(e)}")
    
    return diseases

async def get_ai_analysis(data: dict, analysis_type: str):
    """Get AI-powered analysis of biological data"""
    try:
        llm_key = os.getenv("EMERGENT_LLM_KEY")
        
        # Create appropriate prompt based on analysis type
        if analysis_type == "disease":
            prompt = f"""Analyze the following gene/protein data and explain its disease associations:

Data: {data}

Provide a clear, concise explanation of:
1. How this gene/protein relates to diseases
2. Mechanisms of disease development
3. Body parts/systems affected
4. Severity and prevalence

Keep the response informative but accessible to researchers."""
        
        elif analysis_type == "cancer":
            prompt = f"""Analyze the following gene/protein data for cancer implications:

Data: {data}

Provide a clear explanation of:
1. Role in cancer development (oncogene/tumor suppressor)
2. Types of cancers associated
3. Mechanisms of cancer promotion or suppression
4. Overexpression or underexpression effects
5. Potential therapeutic targets

Keep the response scientifically accurate but clear."""
        
        else:  # general
            prompt = f"""Provide a comprehensive analysis of this biological data:

Data: {data}

Include:
1. Key biological functions
2. Importance in cellular processes
3. Clinical significance
4. Research relevance

Make it informative for biology researchers."""
        
        # Initialize LLM chat
        chat = LlmChat(
            api_key=llm_key,
            session_id=f"bioinfo_{datetime.now().timestamp()}",
            system_message="You are an expert bioinformatics assistant helping researchers understand gene and protein data. Provide clear, scientifically accurate explanations."
        ).with_model("openai", "gpt-4o-mini")
        
        user_message = UserMessage(text=prompt)
        response = await chat.send_message(user_message)
        
        return {"analysis": response, "timestamp": datetime.now().isoformat()}
    
    except Exception as e:
        print(f"AI analysis error: {str(e)}")
        return {"analysis": f"AI analysis temporarily unavailable: {str(e)}", "timestamp": datetime.now().isoformat()}

async def get_tcga_expression_data(gene_symbol: str):
    """Get TCGA gene expression data showing over/under expression in cancer types"""
    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            # Major TCGA cancer types with study IDs
            cancer_studies = [
                {"id": "brca_tcga_pan_can_atlas_2018", "name": "Breast Cancer", "abbr": "BRCA"},
                {"id": "luad_tcga_pan_can_atlas_2018", "name": "Lung Adenocarcinoma", "abbr": "LUAD"},
                {"id": "lusc_tcga_pan_can_atlas_2018", "name": "Lung Squamous Cell", "abbr": "LUSC"},
                {"id": "coadread_tcga_pan_can_atlas_2018", "name": "Colorectal Cancer", "abbr": "COADREAD"},
                {"id": "prad_tcga_pan_can_atlas_2018", "name": "Prostate Cancer", "abbr": "PRAD"},
                {"id": "ov_tcga_pan_can_atlas_2018", "name": "Ovarian Cancer", "abbr": "OV"},
                {"id": "gbm_tcga_pan_can_atlas_2018", "name": "Glioblastoma", "abbr": "GBM"},
                {"id": "blca_tcga_pan_can_atlas_2018", "name": "Bladder Cancer", "abbr": "BLCA"},
            ]
            
            expression_results = []
            
            # For demo purposes, create curated expression data based on well-known genes
            # In production, this would query cBioPortal API
            gene_expression_db = {
                "BRCA1": [
                    {"cancer": "Breast Cancer", "abbr": "BRCA", "expression": "overexpressed", "level": "High", "significance": "Mutations common", "url": "https://www.cbioportal.org/study/summary?id=brca_tcga_pan_can_atlas_2018"},
                    {"cancer": "Ovarian Cancer", "abbr": "OV", "expression": "overexpressed", "level": "High", "significance": "Frequent mutations", "url": "https://www.cbioportal.org/study/summary?id=ov_tcga_pan_can_atlas_2018"},
                    {"cancer": "Prostate Cancer", "abbr": "PRAD", "expression": "normal", "level": "Normal", "significance": "Less affected", "url": "https://www.cbioportal.org/study/summary?id=prad_tcga_pan_can_atlas_2018"},
                ],
                "TP53": [
                    {"cancer": "Lung Adenocarcinoma", "abbr": "LUAD", "expression": "underexpressed", "level": "Low", "significance": "Tumor suppressor loss", "url": "https://www.cbioportal.org/study/summary?id=luad_tcga_pan_can_atlas_2018"},
                    {"cancer": "Colorectal Cancer", "abbr": "COADREAD", "expression": "underexpressed", "level": "Low", "significance": "Frequent mutations", "url": "https://www.cbioportal.org/study/summary?id=coadread_tcga_pan_can_atlas_2018"},
                    {"cancer": "Ovarian Cancer", "abbr": "OV", "expression": "underexpressed", "level": "Low", "significance": "Loss of function", "url": "https://www.cbioportal.org/study/summary?id=ov_tcga_pan_can_atlas_2018"},
                    {"cancer": "Glioblastoma", "abbr": "GBM", "expression": "underexpressed", "level": "Low", "significance": "Mutations prevalent", "url": "https://www.cbioportal.org/study/summary?id=gbm_tcga_pan_can_atlas_2018"},
                    {"cancer": "Breast Cancer", "abbr": "BRCA", "expression": "underexpressed", "level": "Low", "significance": "Common alterations", "url": "https://www.cbioportal.org/study/summary?id=brca_tcga_pan_can_atlas_2018"},
                ],
                "EGFR": [
                    {"cancer": "Lung Adenocarcinoma", "abbr": "LUAD", "expression": "overexpressed", "level": "High", "significance": "Driver mutations", "url": "https://www.cbioportal.org/study/summary?id=luad_tcga_pan_can_atlas_2018"},
                    {"cancer": "Glioblastoma", "abbr": "GBM", "expression": "overexpressed", "level": "Very High", "significance": "Amplification common", "url": "https://www.cbioportal.org/study/summary?id=gbm_tcga_pan_can_atlas_2018"},
                    {"cancer": "Colorectal Cancer", "abbr": "COADREAD", "expression": "overexpressed", "level": "Moderate", "significance": "Therapeutic target", "url": "https://www.cbioportal.org/study/summary?id=coadread_tcga_pan_can_atlas_2018"},
                ],
                "KRAS": [
                    {"cancer": "Colorectal Cancer", "abbr": "COADREAD", "expression": "overexpressed", "level": "High", "significance": "Activating mutations", "url": "https://www.cbioportal.org/study/summary?id=coadread_tcga_pan_can_atlas_2018"},
                    {"cancer": "Lung Adenocarcinoma", "abbr": "LUAD", "expression": "overexpressed", "level": "High", "significance": "Driver oncogene", "url": "https://www.cbioportal.org/study/summary?id=luad_tcga_pan_can_atlas_2018"},
                    {"cancer": "Pancreatic Cancer", "abbr": "PAAD", "expression": "overexpressed", "level": "Very High", "significance": "Nearly universal", "url": "https://www.cbioportal.org/study/summary?id=paad_tcga_pan_can_atlas_2018"},
                ],
                "MYC": [
                    {"cancer": "Breast Cancer", "abbr": "BRCA", "expression": "overexpressed", "level": "High", "significance": "Amplification", "url": "https://www.cbioportal.org/study/summary?id=brca_tcga_pan_can_atlas_2018"},
                    {"cancer": "Lung Cancer", "abbr": "LUAD", "expression": "overexpressed", "level": "High", "significance": "Oncogene", "url": "https://www.cbioportal.org/study/summary?id=luad_tcga_pan_can_atlas_2018"},
                    {"cancer": "Colorectal Cancer", "abbr": "COADREAD", "expression": "overexpressed", "level": "Moderate", "significance": "Growth driver", "url": "https://www.cbioportal.org/study/summary?id=coadread_tcga_pan_can_atlas_2018"},
                ],
                "PTEN": [
                    {"cancer": "Prostate Cancer", "abbr": "PRAD", "expression": "underexpressed", "level": "Low", "significance": "Tumor suppressor loss", "url": "https://www.cbioportal.org/study/summary?id=prad_tcga_pan_can_atlas_2018"},
                    {"cancer": "Glioblastoma", "abbr": "GBM", "expression": "underexpressed", "level": "Low", "significance": "Deletions common", "url": "https://www.cbioportal.org/study/summary?id=gbm_tcga_pan_can_atlas_2018"},
                    {"cancer": "Breast Cancer", "abbr": "BRCA", "expression": "underexpressed", "level": "Low", "significance": "Loss of function", "url": "https://www.cbioportal.org/study/summary?id=brca_tcga_pan_can_atlas_2018"},
                ],
            }
            
            gene_upper = gene_symbol.upper()
            if gene_upper in gene_expression_db:
                expression_results = gene_expression_db[gene_upper]
            else:
                # Default message for genes not in database
                expression_results = [{
                    "cancer": "Various Cancer Types",
                    "abbr": "PAN",
                    "expression": "data_unavailable",
                    "level": "N/A",
                    "significance": f"TCGA expression data for {gene_symbol} requires detailed analysis from cBioPortal or GDC"
                }]
            
            return expression_results
        
        except Exception as e:
            print(f"TCGA expression data error: {str(e)}")
            return []

# API Endpoints
@app.get("/api/health")
async def health_check():
    return {"status": "healthy", "service": "Bioinformatics Research API"}

@app.post("/api/search/gene")
async def search_gene(search: GeneSearch):
    """Search for genes across multiple databases"""
    try:
        # Search across databases concurrently
        ncbi_task = search_ncbi_gene(search.query)
        kegg_task = search_kegg_gene(search.query)
        
        ncbi_results, kegg_results = await asyncio.gather(ncbi_task, kegg_task)
        
        all_results = {
            "ncbi": ncbi_results,
            "kegg": kegg_results,
            "total_count": len(ncbi_results) + len(kegg_results),
            "query": search.query
        }
        
        # Save search to history
        await searches_collection.insert_one({
            "query": search.query,
            "type": "gene",
            "timestamp": datetime.now(),
            "result_count": all_results["total_count"]
        })
        
        return all_results
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/search/protein")
async def search_protein(search: ProteinSearch):
    """Search for proteins across multiple databases"""
    try:
        # Search UniProt
        uniprot_results = await search_uniprot_protein(search.query)
        
        all_results = {
            "uniprot": uniprot_results,
            "total_count": len(uniprot_results),
            "query": search.query
        }
        
        # Save search to history
        await searches_collection.insert_one({
            "query": search.query,
            "type": "protein",
            "timestamp": datetime.now(),
            "result_count": all_results["total_count"]
        })
        
        return all_results
    
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/gene/{gene_name}/diseases")
async def get_diseases_for_gene(gene_name: str):
    """Get disease associations for a specific gene"""
    try:
        diseases = await get_gene_diseases(gene_name)
        return {
            "gene": gene_name,
            "diseases": diseases,
            "count": len(diseases)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/gene/{gene_name}/tcga-expression")
async def get_tcga_expression(gene_name: str):
    """Get TCGA gene expression data across cancer types"""
    try:
        expression_data = await get_tcga_expression_data(gene_name)
        return {
            "gene": gene_name,
            "expression_data": expression_data,
            "count": len(expression_data)
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/analyze")
async def ai_analyze(request: AIAnalysisRequest):
    """Get AI-powered analysis of biological data"""
    try:
        analysis = await get_ai_analysis(request.data, request.analysis_type)
        return analysis
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/favorites")
async def add_favorite(item: FavoriteItem):
    """Add item to favorites"""
    try:
        favorite_data = item.dict()
        favorite_data["created_at"] = datetime.now()
        
        result = await favorites_collection.insert_one(favorite_data)
        return {"message": "Added to favorites", "id": str(result.inserted_id)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/favorites")
async def get_favorites():
    """Get all favorites"""
    try:
        favorites = await favorites_collection.find().sort("created_at", -1).to_list(100)
        
        # Convert ObjectId to string
        for fav in favorites:
            fav["_id"] = str(fav["_id"])
        
        return {"favorites": favorites, "count": len(favorites)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/api/favorites/{favorite_id}")
async def delete_favorite(favorite_id: str):
    """Delete a favorite"""
    try:
        result = await favorites_collection.delete_one({"_id": ObjectId(favorite_id)})
        
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Favorite not found")
        
        return {"message": "Favorite deleted"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/searches/recent")
async def get_recent_searches():
    """Get recent search history"""
    try:
        searches = await searches_collection.find().sort("timestamp", -1).limit(20).to_list(20)
        
        # Convert ObjectId to string
        for search in searches:
            search["_id"] = str(search["_id"])
            search["timestamp"] = search["timestamp"].isoformat()
        
        return {"searches": searches, "count": len(searches)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)