# AI-Based Smart Advisory System for Rooftop Rainwater Harvesting
 
A decision-support system that estimates how much rainwater a rooftop can collect, suggests a preliminary tank size and screens whether a recharge pit is worth considering.
 
## About
 
Rooftop Rainwater Harvesting (RTRWH) is a simple idea, but choosing what to install at a particular house is harder. The result depends on roof area and material, when the rain falls, household demand and storage capacity, so a large yearly harvest does not guarantee that demand is met all year.
 
This project studies the problem with a month-by-month water-balance simulator and four regression models. The models are trained on 3,000 synthetic household scenarios to test how closely they can reproduce the simulator's annual harvest and tank-size results. The project also proposes a web application in which a homeowner enters a six-digit PIN code and a few household details to receive a preliminary advisory report.
 
**Current status:** the simulator and model comparison are implemented. The web interface and live location-data integration are proposed and not yet built.
 
## Features
 
### Implemented
- Synthetic scenario generator (3,000 households, fixed random seed of 42).
- Monthly water-balance simulation of harvest, demand, storage, supply and overflow.
- Preliminary tank sizing: the smallest tank (500 to 20,000 L) that supplies at least 90% of what a 20,000 L tank would.
- Rule-based recharge-pit screening using soil type, groundwater depth, slope and overflow.
- Comparison of Linear Regression, Decision Tree, Random Forest and Gradient Boosting.
- Holdout testing (80:20), five-fold cross-validation for Random Forest and one-factor sensitivity analysis.
 
### Proposed
- Browser-based interface for phones, tablets and computers.
- PIN-code-based location lookup with user confirmation of the locality.
- Rainfall, groundwater and soil data from IMD, CGWB and SoilGrids.
- Advisory report showing data sources, approximate inputs and warnings.
 
## Requirements
 
* **Operating System:** 64-bit Windows, Linux or macOS.
* **Language:** Python 3.
* **Numerical and Data Libraries:** NumPy for scenario generation and pandas for dataset handling.
* **Machine Learning:** scikit-learn for preprocessing pipelines, regression models and evaluation.
* **Visualisation:** Matplotlib for result charts.
* **Version Control:** Git.
* **IDE:** VS Code or any Python editor.
 
## System Architecture
 
![System architecture of the proposed RTRWH advisory system](images/system-architecture.png)
 
The top lane shows the proposed homeowner application, the middle lane the assessment engine and the bottom lane the data-generation and model-evaluation pipeline implemented in this study.
 
## Output
 
#### Output 1 - Model Comparison
 
![Test-set R2 of the four models for annual harvest and tank capacity](images/model-comparison.png)
 
| Target | Model | R² | MAE (L) | RMSE (L) |
|---|---|---|---|---|
| Annual harvest | Linear Regression | 0.9465 | 8,233.90 | 11,278.10 |
| Annual harvest | Decision Tree | 0.9782 | 5,262.32 | 7,202.77 |
| Annual harvest | **Random Forest** | **0.9953** | **2,501.55** | **3,328.07** |
| Annual harvest | Gradient Boosting | 0.9934 | 3,064.01 | 3,948.71 |
| Tank size | Linear Regression | 0.6842 | 1,468.27 | 1,934.31 |
| Tank size | Decision Tree | 0.7580 | 1,258.11 | 1,693.09 |
| Tank size | **Random Forest** | **0.8342** | **1,050.41** | **1,401.36** |
| Tank size | Gradient Boosting | 0.8040 | 1,164.78 | 1,523.65 |
 
#### Output 2 - Water Balance for a Hypothetical Household
 
![Simulated annual water balance for a hypothetical Coimbatore household](images/water-balance.png)
 
Inputs: 120 m² RCC roof, four occupants, 30 m² garden, 700 mm annual rainfall, loam soil, 4.5 m groundwater depth and 2% slope.
 
| Result | Value |
|---|---|
| Annual harvest | 68,952 L |
| Annual non-potable demand | 78,840 L |
| Suggested tank size | 5,500 L |
| Water supplied from tank | 55,330 L (70.18% of demand) |
| Annual overflow | 13,622 L |
 
**Best model:** Random Forest (R² of 0.9953 for annual harvest and 0.8342 for tank size, measured on synthetic data).
 
## Results and Impact
 
Random Forest gave the best results for both targets. Five-fold cross-validation gave a mean R² of 0.9953 for annual harvest and 0.8499 for tank size.
 
The analysis also shows why harvest potential and demand coverage should be reported separately. Increasing the number of occupants from one to eight reduced demand coverage from 97.84% to 43.05%, while the harvest stayed the same.
 
The system can serve as a starting point for household water planning. It is **not** a substitute for site inspection, structural assessment, hydrogeological testing or engineering design. All results come from synthetic data and have not been validated on real installations.
 
### Future Work
- Replace the assumed rainfall profile with multi-year local records.
- Collect measured roof and household water-use data.
- Compare the monthly model with a daily water-balance model.
- Check recharge screening against field investigations.
- Build and test the web interface with real users.
 
## Articles Published / References
 
1. A. Fewkes, “Modelling the performance of rainwater collection systems: Towards a generalised approach,” *Urban Water*, vol. 1, no. 4, pp. 323–333, 2000, doi: 10.1016/S1462-0758(00)00026-1.
2. A. Campisano et al., “Urban rainwater harvesting systems: Research, implementation and future perspectives,” *Water Research*, vol. 115, pp. 195–209, 2017, doi: 10.1016/j.watres.2017.02.056.
3. L. Breiman, “Random forests,” *Machine Learning*, vol. 45, no. 1, pp. 5–32, 2001, doi: 10.1023/A:1010933404324.
4. J. H. Friedman, “Greedy function approximation: A gradient boosting machine,” *The Annals of Statistics*, vol. 29, no. 5, pp. 1189–1232, 2001, doi: 10.1214/aos/1013203451.
5. M. M. Hasan et al., “Assessing the performance of machine learning and analytical hierarchy process (AHP) models for rainwater harvesting potential zone identification in hilly region, Bangladesh,” *Journal of Asian Earth Sciences: X*, vol. 13, art. 100189, 2025, doi: 10.1016/j.jaesx.2024.100189.
6. L. V. Fulton, R. M. Musal, and F. A. Mendez Mediavilla, “Construction analysis of rainwater harvesting systems,” in *Proc. 2012 Winter Simulation Conference*, 2012.
7. S. S. Anchan and H. C. Shiva Prasad, “Feasibility of roof top rainwater harvesting potential—a case study of South Indian university,” *Cleaner Engineering and Technology*, vol. 4, art. 100206, 2021, doi: 10.1016/j.clet.2021.100206.
8. Central Ground Water Board, *Manual on Artificial Recharge of Ground Water*. Ministry of Water Resources, Government of India, 2007.
9. Department of Posts, Government of India, “All India PIN Code Directory (Through WebService),” Open Government Data Platform India. [Online]. Available: https://data.gov.in/catalog/all-india-pincode-directory-through-webservice
10. D. S. Pai et al., “Development of a new high spatial resolution (0.25° × 0.25°) long period (1901–2010) daily gridded rainfall data set over India and its comparison with existing data sets over the region,” *MAUSAM*, vol. 65, no. 1, pp. 1–18, 2014, doi: 10.54302/mausam.v65i1.851.
11. Central Ground Water Board, “Ground Water Level Monitoring,” Ministry of Jal Shakti, Government of India. [Online]. Available: https://cgwb.gov.in/en/ground-water-level-monitoring
12. L. Poggio et al., “SoilGrids 2.0: Producing soil information for the globe with quantified spatial uncertainty,” *SOIL*, vol. 7, no. 1, pp. 217–240, 2021, doi: 10.5194/soil-7-217-2021.
 
