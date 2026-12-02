/** Segmentos sugeridos. São apenas organizadores: os perfis são adicionados pelo usuário. */
export const SEGMENT_PRESETS = [
  { key: "carros-luxo", name: "Carros de luxo", description: "Concessionárias, colecionadores, criadores de conteúdo automotivo premium." },
  { key: "empreendedorismo", name: "Empreendedorismo", description: "Empreendedores, mentores, negócios e startups." },
  { key: "fitness", name: "Academia e fitness", description: "Academias, personal trainers, nutrição esportiva." },
  { key: "odontologia", name: "Odontologia", description: "Dentistas, clínicas odontológicas, estética dental." },
  { key: "moda", name: "Moda", description: "Marcas, lojas, estilistas e criadores de moda." },
  { key: "imoveis", name: "Imóveis", description: "Imobiliárias, corretores, construtoras e arquitetura." },
  { key: "tecnologia", name: "Tecnologia", description: "Empresas de tecnologia, desenvolvedores, produtos digitais." },
] as const;

export type SegmentPresetKey = (typeof SEGMENT_PRESETS)[number]["key"];
