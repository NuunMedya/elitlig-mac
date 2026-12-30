// Saha ve maç planlama: sitedeki /editor/sahalar çağrı merkezinin masaüstü
// hâli: Arama, Görüşmeler, Program, Takımlar, Performans, Kayıtlar.
import React from "react";
import { ViewHeader } from "../components/ui";
import Desk from "./planning/Desk";

export default function Planning() {
  return (
    <div className="view view--planning">
      <Desk header={<ViewHeader icon="ball" title="Saha ve maç planlama" subtitle="Aramalar, talepler ve saha programı" />} />
    </div>
  );
}
