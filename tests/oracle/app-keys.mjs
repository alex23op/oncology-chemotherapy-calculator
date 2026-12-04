// localStorage keys the app reads/writes (encrypted by the vault as ocenc:<key>). Never rename:
// the vault binds each encrypted entry to its key name.
export const APP_KEYS = [
  "onco_programator_v1", "onco_programator_v1_view", "onco_programator_v1_p", "onco_programator_v1_lb",
  "onco_programator_v1_hist", "onco_programator_v1_del", "onco_programator_v1_b", "onco_programator_v1_calc",
  "onco_programator_v1_lim", "onco_programator_v1_prior", "onco_programator_cap", "onco_patients_v1",
  "onco_sheets_v1", "clinical-treatment-data", "chemo-app-favorite-regimens",
];
