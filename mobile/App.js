// Door-to-Door Race — React Native (Expo) app.
// Tabs: Race Compare, Break-Even Curve, Corridors, Saved Trips. Shares the calculation engine in src/calc.js.
// Made by Farbod Yekta.
import React, { useMemo, useState } from "react";
import {
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";

import citiesData from "./data/cities.json";
import routesData from "./data/routes.json";
import presetsData from "./data/presets.json";
import modesData from "./data/modes.json";
import * as calc from "./src/calc";

const DATA = { cities: citiesData, routes: routesData, presets: presetsData, modes: modesData };

const TABS = [
  { id: "race", label: "Race" },
  { id: "breakeven", label: "Break-Even" },
  { id: "corridors", label: "Corridors" },
  { id: "saved", label: "Saved" },
];

const COLORS = {
  bg: "#f4f6f9",
  card: "#ffffff",
  ink: "#0f172a",
  muted: "#475569",
  subtle: "#64748b",
  border: "#e2e8f0",
  fly: "#2563eb",
  drive: "#0d9488",
  train: "#d97706",
  access: "#94a3b8",
  wait: "#e2e8f0",
};
const MODE_COLOR = { fly: COLORS.fly, drive: COLORS.drive, train: COLORS.train };

const cityById = (id) => citiesData.find((c) => c.id === id) || citiesData[0];
const cityLabel = (c) => c.name + ", " + c.state;

function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => (
        <TouchableOpacity
          key={String(o.value)}
          style={[styles.segment, value === o.value && styles.segmentActive]}
          onPress={() => onChange(o.value)}
        >
          <Text style={[styles.segmentText, value === o.value && styles.segmentTextActive]}>{o.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function Stepper({ label, value, display, onDec, onInc }) {
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.controlLabel}>{label}</Text>
      <View style={styles.stepper}>
        <TouchableOpacity style={styles.stepBtn} onPress={onDec} accessibilityLabel={"Decrease " + label}>
          <Text style={styles.stepBtnText}>−</Text>
        </TouchableOpacity>
        <Text style={styles.stepValue}>{display !== undefined ? display : value}</Text>
        <TouchableOpacity style={styles.stepBtn} onPress={onInc} accessibilityLabel={"Increase " + label}>
          <Text style={styles.stepBtnText}>+</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function CityPicker({ label, value, onChange, exclude }) {
  const sorted = useMemo(() => citiesData.slice().sort((a, b) => a.name.localeCompare(b.name)), []);
  const idx = sorted.findIndex((c) => c.id === value);
  const move = (dir) => {
    let i = idx;
    for (let n = 0; n < sorted.length; n++) {
      i = (i + dir + sorted.length) % sorted.length;
      if (sorted[i].id !== exclude) break;
    }
    onChange(sorted[i].id);
  };
  return (
    <View style={styles.cityPicker}>
      <Text style={styles.controlLabel}>{label}</Text>
      <View style={styles.cityRow}>
        <TouchableOpacity style={styles.stepBtn} onPress={() => move(-1)} accessibilityLabel={"Previous " + label + " city"}>
          <Text style={styles.stepBtnText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.cityName} numberOfLines={1}>{cityLabel(cityById(value))}</Text>
        <TouchableOpacity style={styles.stepBtn} onPress={() => move(1)} accessibilityLabel={"Next " + label + " city"}>
          <Text style={styles.stepBtnText}>›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function TimelineBar({ res, scale }) {
  if (!res.available) {
    return (
      <View style={styles.track}>
        <Text style={styles.naText} numberOfLines={1}>Not available</Text>
      </View>
    );
  }
  return (
    <View style={styles.track}>
      {res.segments.map((sg) => (
        <View
          key={sg.key}
          style={{
            width: (sg.minutes / scale) * 100 + "%",
            backgroundColor: sg.kind === "move" ? MODE_COLOR[res.mode] : sg.kind === "wait" ? COLORS.wait : COLORS.access,
            borderRightWidth: 1.5,
            borderRightColor: "#fff",
          }}
        />
      ))}
    </View>
  );
}

export default function App() {
  const [tab, setTab] = useState("race");
  const [from, setFrom] = useState("washington-dc");
  const [to, setTo] = useState("new-york");
  const [settings, setSettings] = useState(calc.defaultSettings(modesData));
  const [saved, setSaved] = useState([]);

  const set = (patch) => setSettings((s) => calc.normalizeSettings(Object.assign({}, s, patch), modesData));

  const origin = cityById(from);
  const dest = cityById(to);
  const r = useMemo(() => calc.race(origin, dest, settings, DATA), [from, to, settings]);
  const curve = useMemo(() => calc.breakevenCurve(settings, DATA, origin, dest), [from, to, settings]);

  const saveTrip = () => {
    const dup = saved.find((t) => t.from === from && t.to === to && JSON.stringify(t.settings) === JSON.stringify(settings));
    if (dup) return;
    setSaved((list) => [{ id: String(Date.now()), from, to, settings: Object.assign({}, settings) }].concat(list));
  };

  const maxMin = Math.max(...r.results.filter((x) => x.available).map((x) => x.minutes));
  const scale = Math.ceil((maxMin * 1.05) / 60) * 60;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.title}>Door-to-Door Race</Text>
        <Text style={styles.subtitle}>Fly vs. drive vs. train, front door to front door</Text>
        <View style={styles.tabs}>
          {TABS.map((t) => (
            <TouchableOpacity key={t.id} style={[styles.tab, tab === t.id && styles.tabActive]} onPress={() => setTab(t.id)}>
              <Text style={[styles.tabText, tab === t.id && styles.tabTextActive]}>
                {t.label}{t.id === "saved" && saved.length ? " (" + saved.length + ")" : ""}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {tab !== "saved" && tab !== "corridors" && (
          <Card>
            <View style={styles.pickers}>
              <CityPicker label="From" value={from} exclude={to} onChange={setFrom} />
              <TouchableOpacity style={styles.swap} onPress={() => { setFrom(to); setTo(from); }}>
                <Text style={styles.swapText}>⇄</Text>
              </TouchableOpacity>
              <CityPicker label="To" value={to} exclude={from} onChange={setTo} />
            </View>
            <Text style={styles.tripMeta}>{r.distances.roadMiles} mi by road · {r.distances.straightMiles} mi straight-line</Text>
          </Card>
        )}

        {tab !== "saved" && (
          <Card>
            <Stepper label="Travelers" value={settings.travelers} onDec={() => set({ travelers: settings.travelers - 1 })} onInc={() => set({ travelers: settings.travelers + 1 })} />
            <View style={styles.switchRow}>
              <Text style={styles.controlLabel}>TSA PreCheck</Text>
              <Switch value={settings.precheck} onValueChange={(v) => set({ precheck: v })} trackColor={{ true: COLORS.drive }} />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.controlLabel}>Checked bags</Text>
              <Switch value={settings.checkedBags} onValueChange={(v) => set({ checkedBags: v })} trackColor={{ true: COLORS.drive }} />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.controlLabel}>Vehicle</Text>
              <Segmented options={[{ value: "gas", label: "Gas" }, { value: "ev", label: "EV" }]} value={settings.vehicle} onChange={(v) => set({ vehicle: v })} />
            </View>
            {settings.vehicle === "gas" && (
              <>
                <Stepper label="Fuel economy" value={settings.mpg} display={settings.mpg + " mpg"} onDec={() => set({ mpg: settings.mpg - 1 })} onInc={() => set({ mpg: settings.mpg + 1 })} />
                <Stepper label="Gas price" value={settings.gasPrice} display={"$" + Number(settings.gasPrice).toFixed(2)} onDec={() => set({ gasPrice: settings.gasPrice - 0.1 })} onInc={() => set({ gasPrice: settings.gasPrice + 0.1 })} />
              </>
            )}
            <Stepper label="Airport parking" value={settings.parkingDays} display={settings.parkingDays === 0 ? "Drop-off" : settings.parkingDays + " days"} onDec={() => set({ parkingDays: settings.parkingDays - 1 })} onInc={() => set({ parkingDays: settings.parkingDays + 1 })} />
            <View style={styles.switchRow}>
              <Text style={styles.controlLabel}>Traffic & buffer</Text>
              <Segmented options={[{ value: "light", label: "Light" }, { value: "typical", label: "Typical" }, { value: "heavy", label: "Heavy" }]} value={settings.traffic} onChange={(v) => set({ traffic: v })} />
            </View>
          </Card>
        )}

        {tab === "race" && (
          <>
            <View style={[styles.banner, { backgroundColor: r.winner.fastest === "fly" ? "#1e3a8a" : r.winner.fastest === "train" ? "#78350f" : "#134e4a" }]}>
              <Text style={styles.bannerTitle}>{r.winner.headline}</Text>
              <Text style={styles.bannerDetail}>{origin.name} → {dest.name}{r.winner.detail ? " · " + r.winner.detail : ""}</Text>
            </View>
            <Card>
              <Text style={styles.cardTitle}>Door-to-door timeline</Text>
              {r.results.map((res) => (
                <View key={res.mode} style={styles.tlRow}>
                  <View style={styles.tlHead}>
                    <Text style={[styles.tlMode, { color: MODE_COLOR[res.mode] }]}>
                      {calc.MODE_LABELS[res.mode]}{res.available && res.mode === r.winner.fastest ? "  · Fastest" : ""}
                    </Text>
                    <Text style={styles.tlTotal}>
                      {res.available ? calc.formatDuration(res.minutes) + " · " + calc.formatMoney(res.cost) : "—"}
                    </Text>
                  </View>
                  <TimelineBar res={res} scale={scale} />
                </View>
              ))}
              <Text style={styles.legend}>Gray: door ↔ terminal · Light: waiting & checks · Color: in motion</Text>
            </Card>
            {r.results.map((res) => (
              <Card key={res.mode} style={{ borderTopWidth: 4, borderTopColor: MODE_COLOR[res.mode] }}>
                <Text style={styles.cardTitle}>{calc.MODE_LABELS[res.mode]}</Text>
                {!res.available ? (
                  <Text style={styles.muted}>{res.reason}</Text>
                ) : (
                  <>
                    <View style={styles.metrics}>
                      <View style={styles.metric}><Text style={styles.metricLabel}>Door-to-door</Text><Text style={styles.metricValue}>{calc.formatDuration(res.minutes)}</Text></View>
                      <View style={styles.metric}><Text style={styles.metricLabel}>Total cost</Text><Text style={styles.metricValue}>{calc.formatMoney(res.cost)}</Text></View>
                      <View style={styles.metric}><Text style={styles.metricLabel}>Per person</Text><Text style={styles.metricValue}>{calc.formatMoney(res.costPerPerson)}</Text></View>
                      <View style={styles.metric}><Text style={styles.metricLabel}>CO₂ estimate</Text><Text style={styles.metricValue}>{Math.round(res.co2Kg)} kg</Text></View>
                    </View>
                    {res.segments.map((sg) => (
                      <View key={sg.key} style={styles.line}><Text style={styles.muted}>{sg.label}</Text><Text style={styles.lineValue}>{Math.round(sg.minutes)} min</Text></View>
                    ))}
                    {res.costs.map((c) => (
                      <View key={c.label} style={styles.line}><Text style={styles.muted}>{c.label}</Text><Text style={styles.lineValue}>{calc.formatMoney(c.amount)}</Text></View>
                    ))}
                  </>
                )}
              </Card>
            ))}
            <TouchableOpacity style={styles.primaryBtn} onPress={saveTrip}>
              <Text style={styles.primaryBtnText}>Save this trip</Text>
            </TouchableOpacity>
          </>
        )}

        {tab === "breakeven" && (
          <>
            <View style={styles.banner}>
              <Text style={styles.bannerTitle}>
                {curve.breakEvenMiles === null
                  ? "Driving stays faster across 100–1,200 miles"
                  : "Flying beats driving beyond about " + curve.breakEvenMiles + " road miles"}
              </Text>
              <Text style={styles.bannerDetail}>Current trip: {origin.name} → {dest.name} ({curve.current.roadMiles} mi)</Text>
            </View>
            <Card>
              <Text style={styles.cardTitle}>Break-even distance curve</Text>
              <Text style={styles.muted}>Door-to-door time by road distance. Bars are stacked fly / drive / train times at each distance.</Text>
              {curve.points.filter((p) => p.miles % 100 === 0).map((p) => {
                const max = Math.max(...curve.points.map((q) => Math.max(q.fly, q.drive, q.train || 0)));
                const isBE = curve.breakEvenMiles !== null && Math.abs(p.miles - curve.breakEvenMiles) < 50;
                return (
                  <View key={p.miles} style={[styles.curveRow, isBE && styles.curveRowBE]}>
                    <Text style={styles.curveMiles}>{p.miles} mi</Text>
                    <View style={{ flex: 1 }}>
                      <View style={[styles.curveBar, { width: (p.fly / max) * 100 + "%", backgroundColor: COLORS.fly }]} />
                      <View style={[styles.curveBar, { width: (p.drive / max) * 100 + "%", backgroundColor: COLORS.drive }]} />
                      {p.train !== null && <View style={[styles.curveBar, { width: (p.train / max) * 100 + "%", backgroundColor: COLORS.train }]} />}
                    </View>
                    <Text style={styles.curveTimes}>{calc.formatDuration(p.fly)}{" / "}{calc.formatDuration(p.drive)}</Text>
                  </View>
                );
              })}
              <Text style={styles.legend}>Blue: fly · Teal: drive · Amber: train. Highlighted row is nearest the break-even distance.</Text>
            </Card>
            <View style={styles.statRow}>
              <Card style={styles.stat}><Text style={styles.metricLabel}>Fly vs. drive</Text><Text style={styles.metricValue}>{curve.breakEvenMiles === null ? "None" : "≈ " + curve.breakEvenMiles + " mi"}</Text></Card>
              <Card style={styles.stat}><Text style={styles.metricLabel}>Fly vs. train</Text><Text style={styles.metricValue}>{curve.flyVsTrainMiles === null ? (curve.trainShown ? "None" : "No rail") : "≈ " + curve.flyVsTrainMiles + " mi"}</Text></Card>
            </View>
          </>
        )}

        {tab === "corridors" && (
          <>
            <Text style={styles.sectionTitle}>Popular corridors</Text>
            {presetsData.map((p) => {
              const cr = calc.race(cityById(p.from), cityById(p.to), settings, DATA);
              const max = Math.max(...cr.results.filter((x) => x.available).map((x) => x.minutes));
              return (
                <Card key={p.id}>
                  <View style={styles.tlHead}>
                    <Text style={styles.cardTitle}>{cityById(p.from).name} → {cityById(p.to).name}</Text>
                    <Text style={styles.muted}>{cr.distances.roadMiles} mi</Text>
                  </View>
                  <Text style={styles.muted}>{p.note}</Text>
                  {cr.results.map((res) => (
                    <View key={res.mode} style={styles.miniRow}>
                      <Text style={styles.miniLabel}>{calc.MODE_LABELS[res.mode]}</Text>
                      <View style={styles.miniTrack}>
                        {res.available && <View style={{ width: (res.minutes / max) * 100 + "%", height: "100%", backgroundColor: MODE_COLOR[res.mode], borderRadius: 4 }} />}
                      </View>
                      <Text style={styles.miniTime}>{res.available ? calc.formatDuration(res.minutes) : "n/a"}</Text>
                    </View>
                  ))}
                  <View style={styles.tlHead}>
                    <Text style={[styles.tag, { color: MODE_COLOR[cr.winner.fastest] }]}>Fastest: {calc.MODE_LABELS[cr.winner.fastest]}</Text>
                    <TouchableOpacity
                      style={styles.smallBtn}
                      onPress={() => { setFrom(p.from); setTo(p.to); setTab("race"); }}
                    >
                      <Text style={styles.smallBtnText}>Open race</Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              );
            })}
          </>
        )}

        {tab === "saved" && (
          <>
            <Text style={styles.sectionTitle}>Saved trips</Text>
            {saved.length === 0 && (
              <Card><Text style={styles.muted}>No saved trips yet. Run a race and tap “Save this trip”.</Text></Card>
            )}
            {saved.map((t) => {
              const sr = calc.race(cityById(t.from), cityById(t.to), t.settings, DATA);
              return (
                <Card key={t.id}>
                  <Text style={styles.cardTitle}>{cityById(t.from).name} → {cityById(t.to).name}</Text>
                  <Text style={styles.muted}>
                    {sr.settings.travelers} traveler{sr.settings.travelers > 1 ? "s" : ""} · {sr.settings.precheck ? "PreCheck" : "standard TSA"} · {sr.settings.vehicle === "ev" ? "EV" : sr.settings.mpg + " mpg"} · {sr.settings.traffic} traffic
                  </Text>
                  <Text style={[styles.tag, { color: MODE_COLOR[sr.winner.fastest] }]}>Fastest: {calc.MODE_LABELS[sr.winner.fastest]}</Text>
                  <View style={styles.savedActions}>
                    <TouchableOpacity style={styles.smallBtn} onPress={() => { setFrom(t.from); setTo(t.to); setSettings(calc.normalizeSettings(t.settings, modesData)); setTab("race"); }}>
                      <Text style={styles.smallBtnText}>Load</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.smallBtn, styles.dangerBtn]} onPress={() => setSaved((list) => list.filter((x) => x.id !== t.id))}>
                      <Text style={[styles.smallBtnText, { color: "#b91c1c" }]}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              );
            })}
          </>
        )}

        <Text style={styles.footer}>Door-to-Door Race · ClayFolks · MIT License{"\n"}Estimates for planning, not live schedules or prices.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg, paddingTop: RNStatusBar.currentHeight || 0 },
  header: { backgroundColor: "#0f172a", paddingHorizontal: 16, paddingTop: 14, paddingBottom: 0 },
  title: { color: "#f8fafc", fontSize: 22, fontWeight: "800" },
  subtitle: { color: "#94a3b8", fontSize: 13, marginTop: 2 },
  tabs: { flexDirection: "row", marginTop: 10 },
  tab: { paddingVertical: 10, paddingHorizontal: 12, borderBottomWidth: 3, borderBottomColor: "transparent" },
  tabActive: { borderBottomColor: "#2dd4bf" },
  tabText: { color: "#cbd5e1", fontWeight: "600" },
  tabTextActive: { color: "#fff" },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  card: { backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 14, gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: "700", color: COLORS.ink },
  sectionTitle: { fontSize: 19, fontWeight: "800", color: COLORS.ink, marginTop: 4 },
  muted: { color: COLORS.muted, fontSize: 13 },
  controlLabel: { fontSize: 12, fontWeight: "700", color: COLORS.subtle, textTransform: "uppercase", letterSpacing: 0.4 },
  pickers: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  cityPicker: { flex: 1 },
  cityRow: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, marginTop: 4 },
  cityName: { flex: 1, textAlign: "center", fontWeight: "700", color: COLORS.ink, fontSize: 13 },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  stepBtnText: { fontSize: 20, color: COLORS.ink, fontWeight: "700" },
  swap: { padding: 8 },
  swapText: { fontSize: 20, color: COLORS.drive },
  tripMeta: { color: COLORS.muted, fontSize: 12, textAlign: "center" },
  stepperRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  stepper: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: COLORS.border, borderRadius: 8 },
  stepValue: { minWidth: 70, textAlign: "center", fontWeight: "700", color: COLORS.ink },
  switchRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  segmented: { flexDirection: "row", backgroundColor: "#f8fafc", borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 2 },
  segment: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 6 },
  segmentActive: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cbd5e1" },
  segmentText: { color: COLORS.muted, fontWeight: "600", fontSize: 13 },
  segmentTextActive: { color: COLORS.ink },
  banner: { backgroundColor: "#134e4a", borderRadius: 12, padding: 14 },
  bannerTitle: { color: "#fff", fontSize: 17, fontWeight: "800" },
  bannerDetail: { color: "#cbd5e1", fontSize: 13, marginTop: 4 },
  tlRow: { gap: 4, marginTop: 6 },
  tlHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  tlMode: { fontWeight: "800" },
  tlTotal: { fontWeight: "700", color: COLORS.ink },
  track: { flexDirection: "row", height: 26, borderRadius: 6, overflow: "hidden", backgroundColor: "#f8fafc", borderWidth: 1, borderColor: COLORS.border },
  naText: { color: COLORS.subtle, fontStyle: "italic", paddingLeft: 8, alignSelf: "center", fontSize: 12 },
  legend: { color: COLORS.subtle, fontSize: 11, marginTop: 6 },
  metrics: { flexDirection: "row", flexWrap: "wrap" },
  metric: { width: "50%", marginBottom: 6 },
  metricLabel: { fontSize: 11, fontWeight: "700", color: COLORS.subtle, textTransform: "uppercase" },
  metricValue: { fontSize: 18, fontWeight: "800", color: COLORS.ink },
  line: { flexDirection: "row", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: "#f1f5f9", paddingVertical: 3 },
  lineValue: { fontWeight: "600", color: COLORS.ink },
  primaryBtn: { backgroundColor: COLORS.drive, borderRadius: 10, padding: 13, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  curveRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 4 },
  curveRowBE: { backgroundColor: "#ecfeff", borderRadius: 6 },
  curveMiles: { width: 58, fontWeight: "700", color: COLORS.ink, fontSize: 12 },
  curveBar: { height: 6, borderRadius: 3, marginVertical: 1 },
  curveTimes: { width: 64, fontSize: 11, color: COLORS.muted, textAlign: "right" },
  statRow: { flexDirection: "row", gap: 12 },
  stat: { flex: 1 },
  miniRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  miniLabel: { width: 44, fontSize: 12, color: COLORS.muted },
  miniTrack: { flex: 1, height: 9, backgroundColor: "#e2e8f0", borderRadius: 4, overflow: "hidden" },
  miniTime: { width: 64, textAlign: "right", fontSize: 12, fontWeight: "600", color: COLORS.ink },
  tag: { fontWeight: "800", marginTop: 4 },
  smallBtn: { borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 8, paddingVertical: 6, paddingHorizontal: 12 },
  smallBtnText: { fontWeight: "700", color: COLORS.ink },
  dangerBtn: { borderColor: "#fecaca" },
  savedActions: { flexDirection: "row", gap: 8, marginTop: 4 },
  footer: { textAlign: "center", color: COLORS.subtle, fontSize: 12, marginTop: 8 },
});
