import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { AU_STATES, COUNTRIES, COUNTRY_LABEL, HCMC, VN_PROVINCES, hcmcArea, isHcmcWard, type Destination } from "@noodle/core/domain/destination";
import { matches } from "@noodle/core/domain/fold";
import { HCMC_AREAS } from "@noodle/core/domain/hcmc-wards";
import { Button, Field, colors, styles } from "@/components/ui";

/** The web DestinationFields: country, then a VN tỉnh/thành (HCMC picks a phường/xã via its delivery area) or an Australian address. */
export function DestinationFields({ value, onChange }: { value: Destination; onChange: (d: Destination) => void }) {
  const set = (patch: Partial<Destination>) => onChange({ ...value, ...patch });
  const vn = value.country === "VN";
  return (
    <>
      <View style={{ flexDirection: "row", gap: 8 }}>
        {COUNTRIES.map((c) => (
          <Button
            key={c}
            label={COUNTRY_LABEL[c]}
            size="sm"
            variant={value.country === c ? "default" : "outline"}
            testID={`country-${c}`}
            onPress={() => c !== value.country && onChange({ country: c, region: c === "VN" ? HCMC : "", district: "", postcode: null, address: "", company: null })}
          />
        ))}
      </View>
      {!vn && <Field label="Công ty (nếu có)" testID="order-company" value={value.company ?? ""} onChangeText={(company) => set({ company: company || null })} />}
      <Field label={vn ? "Địa chỉ (số nhà, đường)" : "Street address"} testID="order-address" value={value.address} onChangeText={(address) => set({ address })} />
      {vn ? (
        <>
          <Picker label="Tỉnh/Thành" testID="order-region" value={value.region} options={VN_PROVINCES} onPick={(region) => set({ region, district: "" })} />
          {value.region === HCMC ? (
            <HcmcWardPicker district={value.district} onPick={(district) => set({ district })} />
          ) : (
            <Field label="Phường/Xã" testID="order-district" value={value.district} onChangeText={(district) => set({ district })} />
          )}
        </>
      ) : (
        <>
          <Field label="Suburb" testID="order-district" value={value.district} onChangeText={(district) => set({ district })} />
          <Picker label="State" testID="order-region" value={value.region} options={AU_STATES} onPick={(region) => set({ region })} />
          <Field label="Postcode" testID="order-postcode" keyboardType="number-pad" maxLength={4} value={value.postcode ?? ""} onChangeText={(postcode) => set({ postcode })} />
        </>
      )}
    </>
  );
}

const AREAS = HCMC_AREAS.map((a) => a.area);
const ALL_WARDS = HCMC_AREAS.flatMap(({ area, wards }) => wards.map((ward) => ({ ward, area })));

/** 168 wards are too many buttons: search them ("ben thanh", or an old district "go vap"), or narrow by delivery area. */
function HcmcWardPicker({ district, onPick }: { district: string; onPick: (ward: string) => void }) {
  const [picked, setPicked] = useState("");
  const [query, setQuery] = useState("");
  const area = isHcmcWard(district) ? hcmcArea(district) : picked;
  const wards = HCMC_AREAS.find((a) => a.area === area)?.wards ?? [];
  const found = query.trim() ? ALL_WARDS.filter((w) => matches(`${w.ward} ${w.area}`, query)).slice(0, 20) : [];
  return (
    <>
      <Field label="Tìm phường/xã" testID="order-ward-search" value={query} onChangeText={setQuery} placeholder="Gõ tên phường/xã hoặc quận cũ" autoCorrect={false} />
      {query.trim() !== "" && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {found.length === 0 && <Text style={{ color: colors.mutedForeground }}>Không tìm thấy phường/xã</Text>}
          {found.map((w) => (
            <Button
              key={w.ward}
              label={`${w.ward} · ${w.area}`}
              size="sm"
              variant={district === w.ward ? "default" : "outline"}
              testID={`order-ward-found-${w.ward}`}
              onPress={() => {
                onPick(w.ward);
                setQuery("");
              }}
            />
          ))}
        </View>
      )}
      <Picker
        label="Khu vực (quận cũ)"
        testID="order-area"
        value={area}
        options={AREAS}
        onPick={(next) => {
          setPicked(next);
          if (next !== area) onPick("");
        }}
      />
      {area && <Picker label="Phường/Xã" testID="order-district" value={isHcmcWard(district) ? district : ""} options={wards} onPick={onPick} />}
    </>
  );
}

function Picker({ label, testID, value, options, onPick }: { label: string; testID: string; value: string; options: readonly string[]; onPick: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen((v) => !v)} style={[styles.input, { justifyContent: "center" }]}>
        <Text style={{ fontSize: 16, color: value ? colors.foreground : colors.mutedForeground }}>{value || `Chọn ${label.toLowerCase()}`}</Text>
      </Pressable>
      {open && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {options.map((o) => (
            <Button
              key={o}
              label={o}
              size="sm"
              variant={value === o ? "default" : "outline"}
              testID={`${testID}-${o}`}
              onPress={() => {
                onPick(o);
                setOpen(false);
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}
