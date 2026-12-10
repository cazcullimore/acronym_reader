const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../extension/definitions.js");

const { findDefinitions, createMentionPattern } = globalThis.acronymReaderDefinitions;
const entries = (blocks) => Array.from(findDefinitions(blocks), ([key, { expansion }]) => [key, expansion]);
const read = (...paragraphs) => entries(paragraphs.map(text => ({ text })));

test("uses the first expansion even when the acronym appears earlier by itself", () => {
  assert.deepEqual(read(
    "PCR is mentioned here first.",
    "We used polymerase chain reaction (PCR).",
    "A second team defined PCR (principal component regression).",
  ), [["PCR", "polymerase chain reaction"]]);
});

test("accepts reverse definitions, connectors, hyphens, and meaningful numbers", () => {
  assert.deepEqual(read(
    "NLP (natural language processing) helps.",
    "National Institutes of Health (NIH)",
    "Faculty of Arts and Sciences (FAS)",
    "Liquid chromatography–mass spectrometry (LC-MS)",
    "Type 2 (T2) is the heading.",
  ), [
    ["NLP", "natural language processing"], ["NIH", "National Institutes of Health"],
    ["FAS", "Faculty of Arts and Sciences"],
    ["LC-MS", "Liquid chromatography–mass spectrometry"], ["T2", "Type 2"],
  ]);
});

test("handles native titles in document order and rejects unrelated parentheses", () => {
  assert.deepEqual(entries([{
    text: "ATP and adenosine triphosphate (ATP). We ran the study (XYZ).",
    titled: [{ acronym: "ATP", expansion: "Adenosine Triphosphate", offset: 0 }],
  }]), [["ATP", "Adenosine Triphosphate"]]);
  assert.deepEqual(read("Polymerase chain", "reaction (PCR).", "A note. (AN)", "PCR (recent results)"), []);
});

test("matches whole acronyms and regular plurals", () => {
  const mentions = createMentionPattern(new Map([["PCR", ""], ["PCRX", ""]]));
  assert.deepEqual(
    [..."PCR, PCRs, PCR-based, xPCR, PCRX, préPCR".matchAll(mentions)].map(match => match[1]),
    ["PCR", "PCR", "PCR", "PCRX"],
  );
});

test("reads abbreviations within words, figure legends, and annotated parentheses", () => {
  assert.deepEqual(read(
    "Samples were immunoprecipitated (IP) and examined by immunoblotting (IB).",
    "kd, kinase-dead allele; wt, wild-type.",
    "A system uses the Atg11-Binding Domain (11BD) and rapamycin (Rap.).",
    "The team lists para-nitrobenzyl mesylate (PNBM, Abcam).",
    "A later section refers to immunoprecipitation (IP).",
  ), [
    ["IP", "immunoprecipitated"], ["IB", "immunoblotting"],
    ["kd", "kinase-dead allele"], ["wt", "wild-type"],
    ["11BD", "Atg11-Binding Domain"], ["Rap.", "rapamycin"],
    ["PNBM", "para-nitrobenzyl mesylate"],
  ]);
});

test("finds defined symbols inside compound names without matching prose", () => {
  const mentions = createMentionPattern(new Map([["11BD", ""], ["Rap.", ""], ["as", ""], ["RBD", ""]]));
  assert.deepEqual(
    [..."as in Atg19Δ11BD, RBD-linked, Atg11ΔRBD, Rap. and rapid RapX and as-kinase".matchAll(mentions)].map(match => match[1]),
    ["11BD", "RBD", "RBD", "Rap.", "as"],
  );
});

test("records the exact source of the first definition in each format", () => {
  const blocks = [
    { text: "PCR and ATP are mentioned without expansion." },
    { text: "It uses polymerase   chain reaction  (PCR). NLP ( natural language processing)." },
    { text: "Figure. kd, kinase-dead allele." },
    { text: "The ATP is marked up.", titled: [{ acronym: "ATP", expansion: "Adenosine Triphosphate", offset: 4 }] },
    { text: "We use principal component regression (PCR)." },
  ];
  const definitions = findDefinitions(blocks);
  for (const [acronym, index, sourceText] of [
    ["PCR", 1, "polymerase   chain reaction"], ["NLP", 1, "natural language processing"],
    ["kd", 2, "kinase-dead allele"], ["ATP", 3, "ATP"],
  ]) {
    const { block, source } = definitions.get(acronym);
    assert.equal(block, blocks[index]);
    assert.equal(source, block.text.indexOf(sourceText));
  }
});
