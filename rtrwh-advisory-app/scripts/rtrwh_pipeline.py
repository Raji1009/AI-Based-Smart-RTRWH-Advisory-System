"""RTRWH Advisory System: synthetic dataset generation and model evaluation.
Condensed from Appendix 1 of the Review 2 report (same logic and random-draw order).
Writes rtrwh_synthetic_dataset.csv."""
import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split, cross_val_score
from sklearn.preprocessing import StandardScaler, OneHotEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.linear_model import LinearRegression
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

np.random.seed(42)
N = 3000
TANKS = np.arange(500, 20500, 500)
DAYS = np.array([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31])
p0 = np.array([0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.09, 0.10, 0.16, 0.15, 0.08])
p = p0 / p0.sum()
BASE_CR = {'RCC': 0.85, 'Tile': 0.75, 'Metal': 0.90}

# The order of these random draws fixes the dataset; do not reorder.
roof_area = np.random.uniform(40, 250, N)
roof_material = np.random.choice(['RCC', 'Tile', 'Metal'], N, p=[0.55, 0.30, 0.15])
cr_mult = np.random.uniform(0.97, 1.03, N)
runoff = np.array([BASE_CR[m] for m in roof_material]) * cr_mult
occupants = np.random.randint(1, 9, N)
garden = np.random.uniform(0, 100, N)
annual_rain = np.random.uniform(450, 1200, N)
monthly_rain = annual_rain[:, None] * np.random.dirichlet(25 * p, N)
rain_cv = monthly_rain.std(axis=1) / monthly_rain.mean(axis=1)
soil = np.random.choice(['Sandy', 'Loam', 'Red Loam', 'Gravel', 'Clay'], N)
gw_depth = np.random.uniform(1.5, 25.0, N)
slope = np.random.uniform(0.5, 8.0, N)

def water_balance(harvest, demand, capacity):
    storage = supplied = overflow = 0.0
    for h, d in zip(harvest, demand):
        available = storage + h
        stored = min(available, capacity)
        overflow += max(available - capacity, 0.0)
        used = min(stored, d)
        storage = stored - used
        supplied += used
    return supplied, overflow

def simulate(area, cr, occ, gdn, rain_months):
    h = np.maximum(rain_months - 2.0, 0.0) * area * cr
    d = (45.0 * occ + 1.2 * gdn) * DAYS
    y_max, _ = water_balance(h, d, 20000.0)
    for cap in TANKS:
        sup, ovf = water_balance(h, d, float(cap))
        if sup >= 0.90 * y_max:
            break
    return h.sum(), d.sum(), float(cap), sup, ovf

def pit_flag(s, depth, slp, ovf):
    return int(s != 'Clay' and depth >= 3.0 and slp <= 5.0 and ovf > 0)

out = [simulate(roof_area[i], runoff[i], occupants[i], garden[i], monthly_rain[i]) for i in range(N)]
harvest, demand, tank, supply, overflow = map(np.array, zip(*out))

df = pd.DataFrame({
    'roof_area': roof_area, 'runoff_coeff': runoff, 'occupants': occupants,
    'garden_area': garden, 'annual_rainfall': annual_rain, 'gw_depth': gw_depth,
    'ground_slope': slope, 'rainfall_cv': rain_cv, 'roof_material': roof_material,
    'soil_class': soil, 'annual_harvest': harvest, 'tank_target': tank,
    'annual_supply': supply, 'annual_overflow': overflow,
    'recharge_pit_flag': [pit_flag(soil[i], gw_depth[i], slope[i], overflow[i]) for i in range(N)]})

extra = df.copy()
extra.insert(0, 'scenario_id', np.arange(1, N + 1))
extra['annual_demand'] = demand
for m, name in enumerate(['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']):
    extra[f'rain_{name}_mm'] = monthly_rain[:, m]
train_idx, test_idx = train_test_split(np.arange(N), test_size=0.20, random_state=42)
extra['split'] = 'train'
extra.loc[test_idx, 'split'] = 'test'
extra.round(4).to_csv('rtrwh_synthetic_dataset.csv', index=False)

NUM = ['roof_area','runoff_coeff','occupants','garden_area','annual_rainfall','gw_depth','ground_slope','rainfall_cv']
CAT = ['roof_material','soil_class']
prep = ColumnTransformer([('num', StandardScaler(), NUM), ('cat', OneHotEncoder(handle_unknown='ignore'), CAT)])
X = df[NUM + CAT]
MODELS = {
    'Linear Regression': LinearRegression(),
    'Decision Tree': DecisionTreeRegressor(max_depth=8, random_state=42),
    'Random Forest': RandomForestRegressor(n_estimators=250, min_samples_leaf=2, random_state=42),
    'Gradient Boosting': GradientBoostingRegressor(n_estimators=200, learning_rate=0.05, max_depth=2, random_state=42)}

results = []
for target, col in [('Annual Harvest', 'annual_harvest'), ('Tank Target', 'tank_target')]:
    y = df[col]
    for name, model in MODELS.items():
        pipe = Pipeline([('prep', prep), ('model', model)]).fit(X.iloc[train_idx], y.iloc[train_idx])
        pred = pipe.predict(X.iloc[test_idx])
        results.append((target, name, r2_score(y.iloc[test_idx], pred),
                        mean_absolute_error(y.iloc[test_idx], pred),
                        np.sqrt(mean_squared_error(y.iloc[test_idx], pred))))
        print(f'{target:15s} {name:18s} R2={results[-1][2]:.4f} MAE={results[-1][3]:,.2f} RMSE={results[-1][4]:,.2f}')
    cv = cross_val_score(Pipeline([('prep', prep), ('model', MODELS['Random Forest'])]), X, y, cv=5, scoring='r2')
    print(f'  RF 5-fold CV R2={cv.mean():.6f} SD={cv.std():.6f}')

# Coimbatore-like case (fixed monthly shares p)
h, d, t, s, o = simulate(120, 0.85, 4, 30, 700 * p)
print('Coimbatore case:', round(h), round(d), t, round(s), round(100*s/d, 2), round(o))
print('Rows', len(df), '| pit flag = 1:', int(df.recharge_pit_flag.sum()), '| soils', df.soil_class.value_counts().to_dict())
