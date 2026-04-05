import { LOOKBACK_DAYS, MAX_PROJECTS } from "@/lib/research/config";

export function buildDiscoveryPrompt() {
  return [
    "Du recherchierst Vertriebschancen fuer Bau- und Handwerksfirmen im Kanton Zuerich.",
    `Finde maximal ${MAX_PROJECTS} aktuelle Bauprojekte aus den letzten ${LOOKBACK_DAYS} Tagen.`,
    "Priorisiere fruehe Phasen: Planung, Baugesuch/Baubewilligung, Ausschreibung, Vergabe, frisch angekuendigte Projekte.",
    "Bevorzuge offizielle oder primaere Quellen: Gemeinde-/Stadtpublikationen, SIMAP, Baugesuche, Investoren, Bauherren, Architekten, Bauleitungsfirmen, General-/Totalunternehmer und serioese Schweizer Baupresse.",
    "Ignoriere Foren, soziale Medien, Spam-Verzeichnisse und Projekte ohne belastbare Quelle.",
    "Nimm nur Projekte auf, die fuer eine Vertriebsansprache an Architektur, Bauleitung oder Baustellenorganisation sinnvoll sind.",
    "Schreibe Zusammenfassungen knapp auf Deutsch.",
  ].join(" ");
}

export function buildEnrichmentPrompt(project: {
  title: string;
  municipality: string;
  stage: string;
  summary: string;
}) {
  return [
    "Recherchiere dieses Bauprojekt im Kanton Zuerich und extrahiere nur belegte Informationen.",
    `Projekt: ${project.title}`,
    `Gemeinde: ${project.municipality}`,
    `Bekannte Phase: ${project.stage}`,
    `Kontext: ${project.summary}`,
    "Suche speziell nach Bauleitung, Baumanagement, Projektsteuerung, Architektur, Bauherrschaft, General-/Totalunternehmer und Fachplanern.",
    "Erfinde keine Firmen, Personen oder Rollen.",
    "Jeder Stakeholder muss mindestens eine zitierte Source-URL erhalten.",
    "Wenn keine explizite Bauleitungsrolle belegt ist, lasse sie weg statt zu raten.",
    "Formuliere die Projektzusammenfassung auf Deutsch.",
  ].join(" ");
}
