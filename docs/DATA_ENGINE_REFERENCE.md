# Data Engine Reference

Complete API reference for the Playlist Data Engine. Contains all type definitions, class constructors, and method signatures.

**For usage examples, see [USAGE_IN_OTHER_PROJECTS.md](USAGE_IN_OTHER_PROJECTS.md)**

## Table of Contents

1. [Quick Export Reference](#quick-export-reference)
2. [Data Types](#data-types)
3. [Core Modules](#core-modules)
4. [Beat Detection](#beat-detection)
   - [BeatMapGenerator](#beatmapgenerator)
   - [BeatStream](#beatstream)
   - [GrooveAnalyzer](#grooveanalyzer)
   - [OnsetStrengthEnvelope](#onsetstrengthenvelope)
   - [BeatTracker](#beattracker)
   - [TempoDetector](#tempodetector)
   - [Beat Detection Utilities](#beat-detection-utilities)
5. [Procedural Rhythm Generation](#procedural-rhythm-generation)
   - [RhythmGenerator](#rhythmgenerator)
   - [MultiBandAnalyzer](#multibandanalyzer)
   - [TransientDetector](#transientdetector)
   - [RhythmQuantizer](#rhythmquantizer)
   - [TempoAwareQuantizer](#tempoawarequantizer)
   - [PhraseAnalyzer](#phraseanalyzer)
   - [DensityAnalyzer](#densityanalyzer)
   - [StreamScorer](#streamscorer)
   - [CompositeStreamGenerator](#compositestreamgenerator)
   - [RhythmicBalancer](#rhythmicbalancer)
   - [DifficultyVariantGenerator](#difficultyvariantgenerator)
   - [Density-Based Generation](#density-based-generation)
6. [Pitch Detection & Button Mapping](#pitch-detection--button-mapping)
   - [PitchDetector](#pitchdetector)
   - [EssentiaPitchDetector](#essentiapitchdetector)
   - [PitchBeatLinker](#pitchbeatlinker)
   - [MelodyContourAnalyzer](#melodycontouranalyzer)
   - [ButtonMapper](#buttonmapper)
   - [LevelGenerator](#levelgenerator)
   - [BeatConverter](#beatconverter)
   - [LevelSerializer](#levelserializer)
7. [Progression System](#progression-system)
8. [Configuration](#configuration)
9. [Environmental Sensors](#environmental-sensors)
10. [Gaming Integration](#gaming-integration)
11. [Combat System](#combat-system)
    - [SeededDiceRoller](#seededdiceroller)
    - [CombatAI](#combatai)
    - [AICombatRunner](#aicombatrunner)
    - [CombatMetricsTracker](#combatmetricstracker)
    - [CombatSimulator](#combatsimulator)
    - [BalanceValidator](#balancevalidator)
    - [ParameterSweep](#parametersweep)
    - [ComparativeAnalyzer](#comparativeanalyzer)
    - [DifficultyCalculator](#difficultycalculator)
12. [Enemy Generation](#enemy-generation)
13. [Equipment System](#equipment-system)
   - [Equipment Types](#equipment-types)
   - [EquipmentEffectApplier](#equipmenteffectapplier)
   - [EquipmentValidator](#equipmentvalidator)
   - [Equipment Generator](#equipment-generator)
   - [Equipment Modifier](#equipment-modifier)
   - [Equipment Spawn Helper](#equipment-spawn-helper)
   - [BoxOpener](#boxopener)
14. [Extensibility System](#extensibility-system)
    - [ExtensionManager](#extensionmanager)
    - [FeatureQuery](#featurequery)
    - [FeatureValidator](#featurevalidator)
    - [WeightedSelector](#weightedselector)
    - [SkillQuery](#skillquery)
    - [Skill Prerequisites](#skill-prerequisites)
    - [SkillValidator](#skillvalidator)
    - [SpellQuery](#spellquery)
    - [Spell Prerequisites](#spell-prerequisites)
    - [SpellValidator](#spellvalidator)
    - [Custom Races](#custom-races)
    - [Subrace Support](#subrace-support)
    - [Custom Classes](#custom-classes)

    **For spawn rates, CharacterGenerator extensions, validation rules, and advanced patterns, see [EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)**
15. [Directory Client](#directory-client)
    - [createDirectoryClient](#createdirectoryclient)
    - [Reader Exports](#reader-exports)
    - [Reader-Level Search](#reader-level-search)
    - [Sparse Download Store](#sparse-download-store)
    - [Sentinels](#sentinels)
    - [Pins and Gateway Defaults](#pins-and-gateway-defaults)
16. [Cross-References](#cross-references)

---

## Quick Export Reference

A concise overview of all main exports from the library, organized by category.

### Core Functionality

| Export | Description | Section |
|--------|-------------|---------|
| `PlaylistParser` | Parse playlist JSON/Araweave data | [Core Modules](#core-modules) |
| `MetadataExtractor` | Extract metadata from track objects | [Core Modules](#core-modules) |
| `getAudioUrls`, `getImageUrls`, etc. | Simple playlist data extraction utilities | [Core Modules](#core-modules) |
| `getTrackMetadata`, `getTrackExtras`, `evaluateMixConditions` | Track extras: stems, mixes, lyrics, visualizer, video, vrm, merch, credits, game charts | [Track Extras](#track-extras) |
| `resolveSelectedMix`, `findMixByName`, `getPreferredMixByQuality`, `getUniqueMixes`, `resolveMixUrl`, `selectMix` | Alternate mixes: entry-pin resolution, name lookup, grouping, URL resolution, playback selection | [Track Extras](#track-extras) |
| `getMixes`, `getMixTracks` | Flattened mixes and per-track mix data across a playlist | [Playlist Utilities](#playlist-utilities) |
| `isIPFS`, `extractIPFSPath`, `resolveIPFSLink` | IPFS URL detection, extraction, and resolution | [GATEWAY_RESOLUTION.md — IPFS URL Utilities](features/core/GATEWAY_RESOLUTION.md#ipfs-url-utilities) |
| `fetchArweaveVerified` | Corruption-aware fetch: validated bytes with AO extra-data detection and /raw/ recovery | [GATEWAY_RESOLUTION.md — AO extra-data verified fetch](features/core/GATEWAY_RESOLUTION.md#ao-extra-data-verified-fetch) |
| `AudioAnalyzer` | Analyze audio frequency characteristics | [Core Modules](#core-modules) |
| `MusicClassifier` | Deep ML classification (genre, mood, vibe) | [Core Modules](#core-modules) |
| `PitchAnalyzer` | Full-track pitch detection with contour analysis | [Core Modules](#core-modules) |
| `SpectrumScanner` | Analyze frequency bands | [Core Modules](#core-modules) |
| `ColorExtractor` | Extract color palettes from images | [Core Modules](#core-modules) |
| `CharacterGenerator` | Generate D&D 5e characters deterministically | [Core Modules](#core-modules) |

### Extensibility

| Export | Description | Section |
|--------|-------------|---------|
| `ExtensionManager` | Register and manage custom content for all categories | [Extensibility System](#extensibility-system) |
| `FeatureQuery` | Query custom class features and racial traits | [Extensibility System](#extensibility-system) |
| `SkillQuery` | Query custom skills | [Extensibility System](#extensibility-system) |
| `SpellQuery` | Query spells with prerequisite validation | [Extensibility System](#extensibility-system) |
| `FeatureValidator` | Validate feature data structures | [Extensibility System](#extensibility-system) |
| `SkillValidator` | Validate skill data structures | [Extensibility System](#extensibility-system) |
| `SpellValidator` | Validate spell data structures | [Extensibility System](#extensibility-system) |
| `FeatureEffectApplier` | Apply feature effects to characters | [Extensibility System](#extensibility-system) |
| `WeightedSelector` | Weighted random selection with multiple modes | [Extensibility System](#extensibility-system) |
| `ensureAllDefaultsInitialized()` | Initialize all default data | [Extensibility System](#extensibility-system) |

### Character Generation

| Export | Description | Section |
|--------|-------------|---------|
| `RaceSelector` | Select character races | [Core Modules](#core-modules) |
| `ClassSuggester` | Suggest classes based on audio | [Core Modules](#core-modules) |
| `AbilityScoreCalculator` | Calculate ability scores | [Core Modules](#core-modules) |
| `SkillAssigner` | Assign skills and proficiencies | [Core Modules](#core-modules) |
| `SpellManager` | Manage spells and casting | [Core Modules](#core-modules) |
| `EquipmentGenerator` | Generate starting equipment | [Equipment System](#equipment-system) |
| `NamingEngine` | Generate character names | [Core Modules](#core-modules) |
| `AppearanceGenerator` | Generate character appearance | [Core Modules](#core-modules) |

### Progression & Leveling

| Export | Description | Section |
|--------|-------------|---------|
| `XPCalculator` | Calculate XP earned and thresholds | [Progression System](#progression-system) |
| `SessionTracker` | Track listening sessions | [Progression System](#progression-system) |
| `ISessionTracker` | Interface for session tracking (dependency injection) | [Progression System](#progression-system) |
| `LevelUpProcessor` | Handle level-ups | [Progression System](#progression-system) |
| `PrestigeSystem` | Track mastery prestige and thresholds | [Progression System](#progression-system) |
| `CharacterUpdater` | Apply sessions to characters | [Progression System](#progression-system) |
| `StatManager` | Manage stat increases | [Stat Increase System](#stat-increase-system) |
| `RhythmXPCalculator` | Calculate XP for rhythm game button presses | [Progression System](#progression-system) |

**Stat Increase Strategies:** `DnD5eStandardStrategy`, `DnD5eSmartStrategy`, `BalancedStrategy`, `PrimaryOnlyStrategy`, `RandomStrategy`, `ManualStrategy`, `createStatIncreaseStrategy` — see [Stat Increase System](#stat-increase-system)

### Equipment System

| Export | Description | Section |
|--------|-------------|---------|
| `EquipmentEffectApplier` | Apply/remove equipment effects when equipping/unequipping | [Equipment System](#equipment-system) |
| `EquipmentModifier` | Enchant, curse, upgrade, and modify equipment | [Equipment System](#equipment-system) |
| `EquipmentSpawnHelper` | Batch spawn equipment by rarity, tags, or templates | [Equipment System](#equipment-system) |
| `BoxOpener` | Open box-type items and generate their contents | [Equipment System](#boxopener) |

**Additional Equipment:** Predefined enchantment library, 38+ pre-built magic items, templates — see [Equipment System](#equipment-system) and [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md)

### Sensors

| Export | Description | Section |
|--------|-------------|---------|
| `EnvironmentalSensors` | GPS, motion, weather, light integration | [Environmental Sensors](#environmental-sensors) |
| `GamingPlatformSensors` | Steam integration | [Gaming Integration](#gaming-integration) |

> **Note:** `SteamAPIClient` is an internal implementation class. Not exported as part of the public API.

### Combat System

| Export | Description | Section |
|--------|-------------|---------|
| `CombatEngine` | Turn-based D&D 5e combat | [Combat System](#combat-system) |
| `InitiativeRoller` | Roll initiative | [Combat System](#combat-system) |
| `AttackResolver` | Resolve attack rolls | [Combat System](#combat-system) |
| `SpellCaster` | Cast spells in combat | [Combat System](#combat-system) |
| `DiceRoller` | Standalone dice rolling utilities | [Combat System](#combat-system) |
| `SeededDiceRoller` | Deterministic dice rolling for simulations | [Combat System](#seededdiceroller) |
| `createSeededRoller` | Factory for creating seeded dice rollers | [Combat System](#seededdiceroller) |
| `CombatAI` | AI decision engine for combatants | [Combat System](#combatai) |
| `AICombatRunner` | Runs full AI-controlled combat encounters | [Combat System](#aicombatrunner) |
| `CombatMetricsTracker` | Computes per-combatant stats from combat history | [Combat System](#combatmetricstracker) |
| `CombatSimulator` | Monte Carlo combat simulation engine | [Combat System](#combatsimulator) |
| `BalanceValidator` | Validates encounter balance via simulation | [Combat System](#balancevalidator) |
| `ParameterSweep` | Sweeps a parameter across a range with simulations | [Combat System](#parametersweep) |
| `ComparativeAnalyzer` | Compares two encounter configurations | [Combat System](#comparativeanalyzer) |
| `DifficultyCalculator` | Suggests enemy CR for target difficulty | [Combat System](#difficultycalculator) |
| `EnemyGenerator` | Generate enemies and encounters | [Enemy Generation](#enemy-generation) |
| `PartyAnalyzer` | Analyze party strength for encounters | [Enemy Generation](#enemy-generation) |

**Combat AI Types:** `AIPlayStyle`, `AIConfig`, `AIDecision`, `AIThreatAssessment`, `CombatantMetrics` — see [CombatAI](#combatai)

**Combat Types:** `StatusEffect`, `StatusEffectMechanics`, `CombatAction`, `CombatResult`, `Combatant`, `CombatInstance`, `DamageRoll`, `DiceRollerAPI` — see [Combat Types](#combat-types)

**Simulation & Analysis Types:** `SimulationConfig`, `SimulationResults`, `SimulationSummary`, `CombatantSimulationMetrics`, `EnemyGenerationRecord`, `HistogramBucket`, `PartyConfig`, `EncounterConfig`, `SimulationRunDetail`, `AICombatResult`, `BalanceReport`, `BalanceRecommendation`, `DifficultyVariance`, `SweepVariable`, `SweepParams`, `SweepResults`, `SweepDataPoint`, `SweepEnemyConfig`, `ComparisonConfig`, `ComparisonOptions`, `ComparisonResult`, `DeltaMetrics`, `CombatantDelta`, `SignificanceResult`, `DifficultyCalculatorOptions`, `DifficultyEnemyTemplate`, `DifficultySuggestion`, `DifficultyProbe` — see individual sections in [Combat System](#combat-system)

### Beat Detection

| Export | Description | Section |
|--------|-------------|---------|
| `BeatMapGenerator` | Generate beat maps from audio (Ellis DP algorithm) | [Beat Detection](#beat-detection) |
| `BeatStream` | Real-time beat event streaming synchronized with audio | [Beat Detection](#beat-detection) |
| `GrooveAnalyzer` | "Groove meter" for rhythm game consistency tracking | [Beat Detection](#beat-detection) |
| `OnsetStrengthEnvelope` | Perceptual onset strength envelope calculation (Mel spectrogram) | [Beat Detection](#beat-detection) |
| `BeatTracker` | Dynamic Programming beat tracking (Ellis algorithm) | [Beat Detection](#beat-detection) |
| `TempoDetector` | Global tempo estimation with perceptual weighting | [Beat Detection](#beat-detection) |
| `reapplyDownbeatConfig` | Recalculate measure labels from manual configuration | [Beat Detection](#beat-detection) |
| `BeatInterpolator` | Fill gaps in beat maps with interpolated beats | [Beat Detection](#beat-detection) |
| `BeatSubdivider` | Subdivide beat maps into rhythmic patterns (half, eighth, sixteenth, triplets, dotted) | [Beat Detection](#beat-detection) |
| `unifyBeatMap` | Convert InterpolatedBeatMap to UnifiedBeatMap for subdivision | [Beat Detection](#beat-detection) |
| `subdivideBeatMap` | One-step convenience function for subdivision | [Beat Detection](#beat-detection) |
| `SubdivisionPlaybackController` | Real-time subdivision switching for practice mode | [Beat Detection](#beat-detection) |

**Beat Key Helpers:** `assignKeyToBeat`, `assignKeysToBeats`, `extractKeyMap`, `clearAllKeys`, `hasRequiredKeys`, `getKeyCount`, `getUsedKeys` — see [Beat Key Helper Functions](#beat-key-helper-functions)

**Beat Utilities:** `hzToMel`, `melToHz`, `resampleAudio`, `createMelFilterbank`, `highPassFilter`, `gaussianSmooth`, `calculateStdDev`, `performBeatFFT`, `performSTFT` — see [Beat Detection Utilities](#beat-detection-utilities)

**Beat Constants:** `DEFAULT_BEATMAP_GENERATOR_OPTIONS`, `DEFAULT_BEATSTREAM_OPTIONS`, `BEAT_ACCURACY_THRESHOLDS`, `BEAT_DETECTION_VERSION`, `BEAT_DETECTION_ALGORITHM`, `HOP_SIZE_PRESETS`, `MEL_BANDS_PRESETS`, `GAUSSIAN_SMOOTH_PRESETS`

**OSE Helper Functions:** `getHopSizeMs`, `getMelBands`, `getGaussianSmoothMs` — see [OSE Parameter Mode Helper Functions](#ose-parameter-mode-helper-functions)

### Procedural Rhythm Generation

| Export | Description | Section |
|--------|-------------|---------|
| `RhythmGenerator` | Main orchestrator for procedural rhythm generation | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `MultiBandAnalyzer` | Split audio into frequency bands for transient detection | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `TransientDetector` | Detect transients using band-specific strategies | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `RhythmQuantizer` | Quantize transients to beat map grid | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `TempoAwareQuantizer` | BPM-aware grid decision constraints for playability | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `PhraseAnalyzer` | Detect duplicate rhythmic phrases | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `DensityAnalyzer` | Measure density (notes/sec) and determine natural difficulty | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `StreamScorer` | Score band streams for rhythmic interest | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `CompositeStreamGenerator` | Create composite stream from best sections | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `RhythmicBalancer` | Enforce metric structure and downbeat anchoring on composite | [Procedural Rhythm Generation](#procedural-rhythm-generation) |
| `DifficultyVariantGenerator` | Generate preset and density-based difficulty variants | [Procedural Rhythm Generation](#procedural-rhythm-generation) |

**Density Generation Helpers:** `deriveAllowedGridTypes`, `calculateMaxAchievableDensity` — see [Density-Based Generation](#density-based-generation)

**Preset Functions:** `getRhythmPreset`, `getRhythmPresetNames` — see [Procedural Rhythm Generation](#procedural-rhythm-generation)

**Preset Constants:** `RHYTHM_PRESETS` — see [Procedural Rhythm Generation](#procedural-rhythm-generation)

### Pitch Detection & Button Mapping

| Export | Description | Section |
|--------|-------------|---------|
| `PitchDetector` | pYIN algorithm for pitch/fundamental frequency detection | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `EssentiaPitchDetector` | Essentia.js WASM pitch detection (6 algorithms incl. polyphonic) | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `PitchBeatLinker` | Link pitch detection to rhythm beat timestamps | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `MelodyContourAnalyzer` | Analyze pitch data for melodic contour information | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `ButtonMapper` | Map pitch analysis to button assignments for rhythm games | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `LevelGenerator` | Main orchestrator for complete rhythm game level generation | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `DensityGenerationConfig` | Configuration for density-based difficulty generation | [Density-Based Generation](#density-based-generation) |
| `BeatConverter` | Convert procedural output to ChartedBeatMap format | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |
| `LevelSerializer` | Serialize/deserialize generated levels to/from export formats | [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) |

**Button Mapping Helpers:** `validateButtonMappingConfig`, `mergeButtonMappingConfig`, `getConsecutiveKeyLimit` — see [Button Mapping Configuration](#button-mapping-configuration)

**Button Mapping Constants:** `DEFAULT_BUTTON_MAPPING_CONFIG`, `CONSECUTIVE_KEY_LIMITS` — see [Button Mapping Configuration](#button-mapping-configuration)

### Directory Client

| Export | Description | Section |
|--------|-------------|---------|
| `createDirectoryClient` | Query layer front door over the three published directory extracts: genres / artists / playlists / tracks / search / download / cache namespaces | [Directory Client](#directory-client) |
| `createMainExtractReader`, `createPlaylistExtractReader`, `createGenerativeExtractReader` | Byte-range readers over one APEX v1 extract: placement, attestation, packed-record reads, ranked search | [Directory Client](#directory-client) |
| `openSearchIndex`, `rankedQuery` | Reader-level trigram search over a decoded search section | [Directory Client](#directory-client) |
| `getCoverage`, `initIndex`, `readCachedRange`, `writeCachedRange`, `storedSizeFor`, `largestHeldRun`, `fillFromSparse`, `isFillRunning`, `clearAll`, `subscribeDownloadStore` | Sparse download store: coverage, block reads/writes, the finish pass, wipe | [Directory Client](#directory-client) |
| `trackKeyHex`, `truncateSha256Key`, `truncateSha256TrackKey` | Directory identity keys: the by-track permalink key and the artist-pair index key | [Directory Client](#directory-client) |
| `sha256Bytes`, `normalizeSearchText`, `searchTrigrams`, `encodeDeltaVarints`, `decodeDeltaVarints` | Hashing, search-text normalization, and posting-list codec used by the directory sections | [Directory Client](#directory-client) |
| `readCensusMirrorSync` | Synchronous first-paint genres wall from the localStorage mirror | [Directory Client](#directory-client) |
| `subscribeRawActivity` | Live feed of raw reads (placement / range / stall) for loading UIs | [Directory Client](#directory-client) |

**Pins:** `DEFAULT_DIRECTORY_TX_IDS`, `DEFAULT_DIRECTORY_PUBLISHED_AT`, `DEFAULT_DIRECTORY_EXTRACT_VERSION`, `DEFAULT_DIRECTORY_GATEWAYS` (see [Pins and Gateway Defaults](#pins-and-gateway-defaults))

**Sentinels:** `DirectoryUnavailableError`, `EXTRACT_UNAVAILABLE`, `PLAYLIST_EXTRACT_UNAVAILABLE`, `GENERATIVE_EXTRACT_UNAVAILABLE` (see [Sentinels](#sentinels))

### Utilities

| Export | Description | Section |
|--------|-------------|---------|
| `generateSeed` | Generate deterministic seeds from blockchain data | [Utilities](#utilities) |
| `hashSeedToFloat` | Hash seed to float in 0.0-1.0 range | [Utilities](#utilities) |
| `hashSeedToInt` | Hash seed to integer in range | [Utilities](#utilities) |
| `deriveSeed` | Derive new seed from base seed with suffix | [Utilities](#utilities) |
| `SeededRNG` | Deterministic random number generator | [Utilities](#utilities) |
| `Logger` / `createLogger` / `LogLevel` | Centralized logging utility | [Utilities](#utilities) |
| `SensorDashboard` / `display*Diagnostics()` | Diagnostic dashboard for sensors | [Utilities](#utilities) |
| `ImageValidator` | Validate icon/image URL fields | [Utilities](#utilities) |

**Validation Schemas:** `PlaylistTrackSchema`, `ServerlessPlaylistSchema`, `AudioProfileSchema`, `AbilityScoresSchema`, `CharacterSheetSchema`, `MixConditionSchema`, `MixInfoSchema`, `StemInfoSchema` — see [Utilities](#utilities)

**Configuration:** `DEFAULT_SENSOR_CONFIG`, `loadConfigFromEnv()`, `mergeConfig()`, `DEFAULT_PROGRESSION_CONFIG`, `mergeProgressionConfig()` — see [Configuration](#configuration)

### Type Exports

All TypeScript types are exported, including:

**Character Types:** `CharacterSheet`, `AbilityScores`, `Skill`, `ProficiencyLevel`, `Race`, `Class`, `Ability`, `GameMode` — see [Data Types](#data-types)

**Generator Types:** `CharacterGeneratorOptions` (includes `gameMode`), `AudioProfile`, `ColorPalette`, `FrequencyBands`, `MusicClassificationProfile`, `ClassificationTag`, `VibeMetrics`, `GenreProfile`, `GenreTag`, `PitchAnalysisProfile`, `PitchContour`, `PitchContourSegment`, `PitchAnalyzerConfig` — see [Data Types](#data-types)

**Context Types:** `EnvironmentalContext`, `GamingContext`, `ListeningSession` — see [Data Types](#data-types)

**Stat Increase Types:** `StatIncreaseConfig`, `StatIncreaseResult`, `StatIncreaseStrategy`, `StatIncreaseOptions`, `StatIncreaseStrategyType`, `StatIncreaseFunction` — see [Stat Increase System](#stat-increase-system)

**Prestige Types:** `PrestigeLevel`, `PrestigeInfo`, `PrestigeResult`, `CustomThresholds` — see [Prestige System](#prestige-system)

**Extensibility Types:** `ClassFeature`, `RacialTrait`, `CustomSkill`, `FeatureEffect`, `FeaturePrerequisite`, `SkillPrerequisite`, `SpellPrerequisite`, `ValidationResult`, `ExtensionCategory` — see [Extensibility System](#extensibility-system) and [PREREQUISITES.md](features/game/PREREQUISITES.md)

**Equipment Types:** `EnhancedEquipment` (primary), `Equipment` (legacy), `InventoryItem`, `EquipmentProperty`, `EquipmentCondition`, `EquipmentModification`, `EnhancedInventoryItem`, `EquipmentMiniFeature`, `SpawnRandomOptions`, `TreasureHoardResult` — see [Equipment System](#equipment-system)

**Box Types:** `BoxDropPool`, `BoxDrop`, `BoxContents`, `BoxOpenResult`, `BoxOpenRequirement`, `BoxOpenError` — see [BoxOpener](#boxopener)

**Enemy Types:** `EnemyCategory`, `EnemyRarity`, `EnemyArchetype`, `EnemyMixMode`, `EncounterDifficulty`, `SignatureAbility`, `AudioPreference`, `EnemyTemplate`, `RarityConfig`, `EnemyGenerationOptions`, `EncounterGenerationOptions`, `EnemyMetadata`, `EnemyFeature`, `StatLevelOverrides`, `LegendaryAction`, `LegendaryConfig`, `InnateSpell`, `SpellcastingConfig` — see [Enemy Generation](#enemy-generation)

**Beat Detection Types:** `Beat`, `BeatMap`, `BeatMapMetadata`, `BeatEvent`, `BeatEventType`, `BeatStreamCallback`, `AudioSyncState`, `BeatMapGeneratorOptions`, `BeatStreamOptions`, `BeatMapJSON`, `BeatAccuracy`, `ButtonPressResult`, `AccuracyThresholds`, `DifficultyPreset`, `TempoEstimate`, `OSEConfig`, `BeatTrackerConfig`, `TempoDetectorConfig`, `TimeSignatureConfig`, `DownbeatSegment`, `DownbeatConfig`, `BeatMapGenerationProgress` — see [Beat Detection](#beat-detection) and [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md)

**Beat Interpolation Types:** `BeatSource`, `BeatWithSource`, `QuarterNoteDetection`, `GapAnalysis`, `InterpolationMetadata`, `InterpolatedBeatMap`, `BeatInterpolationOptions`, `InterpolatedBeatMapJSON`, `TempoSection`, `TempoSectionJSON` — see [Beat Detection](#beat-detection) and [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md)

**Beat Subdivision Types:** `SubdivisionType`, `SubdivisionConfig`, `UnifiedBeatMap`, `SubdividedBeat`, `SubdividedBeatMap`, `SubdivisionMetadata`, `BeatSubdividerOptions` — see [Beat Detection](#beat-detection) and [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md)

**Beat Key Types:** `KeyAssignableBeatMap`, `KeyAssignment` — see [Beat Key Helper Functions](#beat-key-helper-functions)

**OSE Parameter Mode Types:** `HopSizeMode`, `HopSizeConfig`, `MelBandsMode`, `MelBandsConfig`, `GaussianSmoothMode`, `GaussianSmoothConfig` — see [OSE Parameter Modes](#ose-parameter-modes)

**Rhythm Generation Types:** `GeneratedRhythm`, `RhythmGenerationOptions`, `RhythmMetadata`, `OutputMode`, `Band`, `RhythmPresetName`, `RhythmPresetConfig`, `DifficultyVariant`, `DifficultyLevel`, `PresetDifficultyLevel`, `VariantBeat`, `CompositeStream`, `CompositeBeat`, `CompositeSection`, `GeneratedRhythmMap`, `GeneratedBeat`, `GridType`, `GridDecision`, `QuantizedBandStreams`, `QuantizationConfig`, `DensityGenerationConfig`, `DensityValidationConfig`, `DensityValidationResult`, `BandDensityValidationResult`, `TransientAnalysis`, `TransientResult`, `TransientDetectionMethod`, `TransientDetectorConfig`, `BandTransientConfig`, `BandTransientConfigOverrides`, `MultiBandResult`, `BandAnalysis`, `MultiBandAnalyzerConfig`, `PhraseAnalysisResult`, `RhythmicPhrase`, `PhraseOccurrence`, `BandPhraseAnalysis`, `PhraseAnalyzerConfig`, `DensityAnalysisResult`, `BandDensityMetrics`, `SectionDensityMetrics`, `BeatDensityMetrics`, `DensityCategory`, `NaturalDifficulty`, `StreamScoringResult`, `SectionScore`, `SectionWinner`, `ScoringFactors`, `BalancerAction`, `BalanceStats`, `BalanceResult` — see [Procedural Rhythm Generation](#procedural-rhythm-generation)

**Pitch Detection Types:** `PitchDetectorConfig`, `PitchResult` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) and [features/BEAT_DETECTION.md](features/audio/BEAT_DETECTION.md#pitch-detection)

**Pitch Analysis Types:** `PitchAtBeat`, `PitchBandName`, `IntervalCategory`, `PitchDirection`, `PitchBeatLinkerConfig` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping)

**Melody Contour Types:** `MelodyContourAnalysisResult`, `MelodyContour`, `MelodySegment`, `MelodyContourDirection`, `DirectionStats`, `IntervalStats` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping)

**Button Mapping Types:** `ButtonMappingConfig`, `ControllerMode`, `DDRButton`, `GuitarHeroButton`, `Button`, `ButtonPattern`, `ButtonPatternCategory`, `ButtonPatternLibrary`, `MappedLevelResult`, `ButtonMappingMetadata` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) and [features/BEAT_DETECTION.md](features/audio/BEAT_DETECTION.md#button-mapping-strategies)

**Level Generation Types:** `LevelGenerationOptions`, `LevelMetadata`, `GeneratedLevel`, `LevelGenerationProgress`, `LevelProgressCallback`, `AllDifficultiesResult` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping)

**Charted Beat Types:** `ChartedBeat`, `ChartedBeatMap`, `ChartMetadata`, `PitchMetadata`, `RhythmMetadataSummary`, `ChartConversionOptions` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping)

**Level Export Types:** `FullBeatMapExportData`, `FullExportDetectedBeat`, `FullExportMergedBeat`, `FullExportSubdividedBeat`, `SubdivisionExportData`, `ChartExportData`, `ProceduralGenerationMetadata`, `FullBeatMapImportResult`, `TrackReference`, `TrackMatchResult`, `LevelPackExport` — see [Pitch Detection & Button Mapping](#pitch-detection--button-mapping) and [features/BEAT_DETECTION.md](features/audio/BEAT_DETECTION.md#serialization-format)

**Game Data:** `RACE_DATA`, `CLASS_DATA`, `SPELL_DATABASE`, `XP_THRESHOLDS` — see [Game Data Reference](#game-data-reference)

**Directory Types:** `DirectoryClient`, `DirectoryClientConfig`, `DirectoryTxIds`, `DirectoryGateways`, `DirectoryClientMode`, `DirectoryTrackRecord`, `DirectoryPlaylistTrackRecord`, `DirectoryPlaylistFields`, `DirectoryPlaylistRecord`, `DirectoryPlaylistStripRow`, `DirectoryArtistRecord`, `DirectoryArtistTracks`, `DirectoryArtist`, `DirectoryArtistData`, `ArtistFullRecord`, `GenreStats`, `GenresWall`, `GenreOrdinals`, `DisplayRecord`, `TrackLookupHit`, `DirectoryTrackSearchHit`, `DirectoryArtistSearchHit`, `DirectoryPlaylistSearchHit`, `PlaylistRef`, `DirectoryPlaylistSortOrder`, `ArtistPlaylists`, `TrackPlaylists`, `ResolveEstimate`, `ResolveProgress`, `DirectoryDownloadStatus`, `DownloadProgress`, `DirectoryKind`, `CensusSnapshotMirror` (see [Directory Client](#directory-client))

---

## Data Types

Type definitions for all core data structures.

### Playlist Types

*Location:* *[src/core/types/Playlist.ts](../src/core/types/Playlist.ts)*

| Type | Description | Key Properties |
|------|-------------|----------------|
| `ServerlessPlaylist` | Main container object returned by `PlaylistParser` | `name`, `tracks`, `image`, `creator`, `genre?`, `tags?`, `playlist_type?`, `original_playlist_tx_id?`, `playlist_artist?`, `platform?` |
| `PlaylistTrack` | Flattened track object containing audio_url | `audio_url` (critical), `audio_url_lossless?`, `selected_mix?` (name of the pinned mix; absent means primary audio, and when set the audio URLs point at that mix), `title`, `artist`, `image_url`, `image_thumb_url?`, `audio_ipfs_hash?`, `artwork_ipfs_hash?`, `mint_function?`, `mint_price?`, `mint_snapshot_time?`, `mint_token?` (wrapper-level v0.4 mint snapshot), `extras?`, chain data |
| `RawArweavePlaylist` | Raw input schema received from Arweave before parsing | `tracks[].metadata` (stringified JSON), blockchain shell data, v0.4 wrapper fields (`audio_url`/`artwork_url`, IPFS hashes, mint fields) |

### AudioProfile

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Result of the `AudioAnalyzer`. Used to generate characters.

| Property | Type | Description |
|----------|------|-------------|
| `bass_dominance` | number | Bass frequency dominance (0.0 - 1.0) |
| `mid_dominance` | number | Mid-range frequency dominance (0.0 - 1.0) |
| `treble_dominance` | number | Treble frequency dominance (0.0 - 1.0) |
| `average_amplitude` | number | Average amplitude (0.0 - 1.0) |
| `rms_energy?` | number | Root Mean Square energy (perceived loudness) |
| `dynamic_range?` | number | Difference between Peak and RMS (track "punch") |
| `spectral_centroid?` | number | Advanced metric: spectral centroid |
| `spectral_rolloff?` | number | Advanced metric: spectral rolloff |
| `zero_crossing_rate?` | number | Advanced metric: zero crossing rate |
| `color_palette?` | ColorPalette | Color palette extracted from artwork |
| `analysis_metadata` | object | Duration, buffer status, sample positions, timestamp |

### MusicClassificationProfile

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Result of the `MusicClassifier`.

| Property | Type | Description |
|----------|------|-------------|
| `genres` | `ClassificationTag[]` | Array of matched genres |
| `moods` | `ClassificationTag[]` | Array of matched moods and themes |
| `primary_genre` | `string` | The highest-confidence genre tag |
| `mood_tags` | `string[]` | Top semantic mood keywords |
| `vibe_metrics` | `VibeMetrics` | Danceability, energy, valence, etc. |
| `analysis_metadata` | `object` | Duration, models used, timestamp |

### VibeMetrics

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Quantitative vibe and engagement scores.

| Property | Type | Description |
|----------|------|-------------|
| `danceability` | `number?` | Suitability for dancing (0.0 - 1.0) |
| `energy` | `number?` | Perceived energy level (0.0 - 1.0) |
| `valence` | `number?` | Emotional positivity (0.0 - 1.0) |
| `engagement` | `number?` | Track catchiness (0.0 - 1.0) |

### ClassificationTag

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Individual probability match for genre/mood.

| Property | Type | Description |
|----------|------|-------------|
| `name` | `string` | Tag name |
| `confidence` | `number` | Match confidence (0.0 - 1.0) |

### PitchAnalysisProfile

*Location:* *[src/core/analysis/PitchAnalyzer.ts](../src/core/analysis/PitchAnalyzer.ts)*

Result of the `PitchAnalyzer.analyze()` method. Contains per-frame pitch detection results, optional melody contour analysis, and summary statistics.

| Property | Type | Description |
|----------|------|-------------|
| `pitchResults` | `PitchResult[]` | Per-frame pitch detection results |
| `contour` | `PitchContour?` | Melody contour analysis (when `includeContour: true`) |
| `voicingRatio` | `number` | Ratio of voiced to total frames (0.0 - 1.0) |
| `averageFrequency` | `number` | Average frequency of voiced frames (Hz) |
| `medianFrequency` | `number` | Median frequency of voiced frames (Hz) |
| `minFrequency` | `number` | Minimum detected frequency (Hz) |
| `maxFrequency` | `number` | Maximum detected frequency (Hz) |
| `pitchRangeSemitones` | `number` | Pitch range in semitones |
| `lowestNote` | `string \| null` | Lowest detected note name (e.g., "C3") |
| `highestNote` | `string \| null` | Highest detected note name (e.g., "G5") |
| `noteDistribution` | `{ note, count, percentage }[]` | Note frequency distribution, sorted by count |
| `totalFrames` | `number` | Total frames analyzed |
| `voicedFrames` | `number` | Number of voiced frames |
| `directionStats` | `DirectionStats?` | Direction statistics (when contour enabled) |
| `intervalStats` | `IntervalStats?` | Interval statistics (when contour enabled) |
| `analysis_metadata` | `object` | Pipeline metadata: `{ algorithm_used, analyzed_at, duration_analyzed }` |

### PitchContour

*Location:* *[src/core/analysis/PitchAnalyzer.ts](../src/core/analysis/PitchAnalyzer.ts)*

Melody contour analysis result. Populated when `includeContour !== false`.

| Property | Type | Description |
|----------|------|-------------|
| `direction` | `'ascending' \| 'descending' \| 'stable' \| 'mixed'` | Overall melody direction |
| `range` | `{ minNote, maxNote, semitones }` | Pitch range information |
| `segments` | `PitchContourSegment[]` | Melody segments with consistent direction |
| `shortTermDirection` | `PitchContourDirection` | Direction over recent 1-2 frames |
| `mediumTermDirection` | `PitchContourDirection` | Direction over recent 4-8 frames |
| `longTermDirection` | `PitchContourDirection` | Direction over recent 16+ frames |

### PitchContourSegment

*Location:* *[src/core/analysis/PitchAnalyzer.ts](../src/core/analysis/PitchAnalyzer.ts)*

A segment of a pitch contour with consistent direction.

| Property | Type | Description |
|----------|------|-------------|
| `startTime` | `number` | Start time in seconds |
| `endTime` | `number` | End time in seconds |
| `startNote` | `string` | Starting note name (e.g., "C4") |
| `endNote` | `string` | Ending note name (e.g., "G5") |
| `direction` | `'up' \| 'down' \| 'stable'` | Direction of this segment |
| `interval` | `number` | Interval in semitones between start and end |

### SamplingStrategy

*Location:* *[src/core/analysis/AudioAnalyzer.ts](../src/core/analysis/AudioAnalyzer.ts)*

Used by `analyzeTimeline` to determine how often to sample the audio.

| Option | Type | Description |
|--------|------|-------------|
| `type: 'interval'` | object | Sample every `intervalSeconds` |
| `type: 'count'` | object | Generate exactly `count` samples across the whole song |

### AudioTimelineEvent

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Data point for a specific segment of audio.

| Property | Type | Description |
|----------|------|-------------|
| `timestamp` | number | Start time of the segment in seconds |
| `duration` | number | Duration of the segment in seconds |
| `bass` | number | Bass dominance for this segment (0.0 - 1.0) |
| `mid` | number | Mid dominance for this segment (0.0 - 1.0) |
| `treble` | number | Treble dominance for this segment (0.0 - 1.0) |
| `amplitude` | number | RMS amplitude for this segment (backward compatibility) |
| `rms_energy` | number | RMS energy for this segment (same as amplitude, for clarity) |
| `peak` | number | Maximum peak amplitude for this segment |
| `dynamic_range` | number | Dynamic range within this segment (peak - RMS) |
| `spectral_centroid` | number | Frequency brightness measure (always populated) |
| `spectral_rolloff` | number | Frequency below which 85% of energy is contained (always populated) |
| `zero_crossing_rate` | number | Measure of noisiness/percussiveness (always populated) |



### ColorPalette

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Defines a color scheme derived from image analysis using k-means clustering.

*Also known as: Color scheme, palette, dominant colors*

| Property | Type | Description |
|----------|------|-------------|
| `colors` | string[] | Dominant colors ranked by frequency (hex format) |
| `primary_color` | string | Most dominant color |
| `secondary_color?` | string | Secondary color |
| `accent_color?` | string | Accent color |
| `brightness` | number | Average brightness (0.0 - 1.0) |
| `saturation` | number | Average saturation (0.0 - 1.0) |
| `is_monochrome` | boolean | Whether the image is monochrome |

### FrequencyBands

*Location:* *[src/core/types/AudioProfile.ts](../src/core/types/AudioProfile.ts)*

Audio frequency band separation for analysis. Rebalanced v2 ranges prevent treble dominance.

| Band | Range | Spectrum |
|------|-------|----------|
| Bass | 20Hz - 400Hz | 11% (380 Hz) |
| Mid | 400Hz - 4kHz | 52% (3,600 Hz) |
| Treble | 4kHz - 14kHz | 37% (10,000 Hz) |

### Character Types

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

#### Race

*Also known as: Character race, playable race*

Branded type for extensible race names. Default D&D 5e races:

| Race |
|------|
| Human |
| Elf |
| Dwarf |
| Halfling |
| Dragonborn |
| Gnome |
| Half-Elf |
| Half-Orc |
| Tiefling |

**Custom races:** Can be registered via `ExtensionManager`. Use `asRace()` to cast strings and `isValidRace()` for runtime validation.

#### Class

*Also known as: Character class, job, profession*

Branded type for extensible class names. Default D&D 5e classes:

| Class |
|-------|
| Barbarian |
| Bard |
| Cleric |
| Druid |
| Fighter |
| Monk |
| Paladin |
| Ranger |
| Rogue |
| Sorcerer |
| Warlock |
| Wizard |

**Custom classes:** Can be registered via `ExtensionManager`. Use `asClass()` to cast strings and `isValidClass()` for runtime validation.

#### Ability

Standard D&D 5e ability scores:

| Ability | Description |
|---------|-------------|
| STR | Strength |
| DEX | Dexterity |
| CON | Constitution |
| INT | Intelligence |
| WIS | Wisdom |
| CHA | Charisma |

#### Skill

Standard D&D 5e skills:

| Skill | Ability |
|-------|---------|
| athletics | STR |
| acrobatics | DEX |
| sleight_of_hand | DEX |
| stealth | DEX |
| arcana | INT |
| history | INT |
| investigation | INT |
| nature | INT |
| religion | INT |
| animal_handling | WIS |
| insight | WIS |
| medicine | WIS |
| perception | WIS |
| survival | WIS |
| deception | CHA |
| intimidation | CHA |
| performance | CHA |
| persuasion | CHA |

#### ProficiencyLevel

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

Skill proficiency levels:

| Level | Description |
|-------|-------------|
| none | No proficiency |
| proficient | Proficient (add proficiency bonus) |
| expertise | Expertise (add 2× proficiency bonus) |

#### GameMode

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

Character progression rules:

| Mode | Description |
|------|-------------|
| standard | D&D 5e rules (stats capped at 20, increases at levels 4/8/12/16/19, max level 20) |
| uncapped | No stat limits, stat increases EVERY level (unlimited progression) |

#### Attack

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

*Also known as: Weapon attack, combat action*

Combat attack representation.

| Property | Type | Description |
|----------|------|-------------|
| name | string | Attack name |
| bonus | number? | Legacy bonus field (deprecated) |
| attack_bonus | number? | Attack roll bonus |
| damage | string? | Damage description |
| damage_dice | string? | Damage dice (e.g., "1d8") |
| damage_type | string? | Damage type (e.g., "fire", "slashing") |
| type | 'melee' \| 'ranged' \| 'spell'? | Attack type |
| range | number? | Range in feet |
| properties | string[]? | Weapon properties (finesse, versatile, thrown, reach) |

#### Spell

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

Unified spell representation for casting. Supports both player spells (with `damage_dice`, `saving_throw`) and enemy spells (with `damage`, `save`, `tags`). `SpellCaster` handles both naming conventions via fallback (e.g., `spell.damage_dice ?? spell.damage`).

| Property | Type | Description |
|----------|------|-------------|
| name | string | Spell name |
| level | number? | Spell level (0-9) |
| school | string? | Magic school |
| casting_time | string? | Casting time (e.g., "1 action") |
| range | string? | Spell range (string form) |
| rangeFeet? | number | Spell range in feet (numeric form, used by enemy spells) |
| duration | string? | Duration |
| components | string[]? | Components (V, S, M) |
| description | string? | Spell description |
| effect? | string | Effect text (enemy spells — combined with description for status effect detection) |
| icon | string? | Optional icon URL for small UI display |
| image | string? | Optional image URL for larger display |
| damage_dice | string? | Damage dice (player spell format, e.g., "2d6") |
| damage | string? | Damage dice (enemy spell format — `SpellCaster` falls back to this if `damage_dice` is absent) |
| damageType | string? | Damage type (enemy spell format — `SpellCaster` falls back to this if `damage_type` is absent) |
| damage_type | string? | Damage type (player spell format) |
| attack_roll | boolean? | Requires attack roll? |
| saving_throw | string? | Saving throw ability (player spell format, e.g., "dexterity") |
| save | string? | Saving throw ability (enemy spell format, e.g., "DEX") |
| concentration? | boolean | Whether spell requires concentration |
| tags? | string[] | Classification tags for AI decision-making and status effect detection (see below) |
| id? | string | Unique spell identifier |

**Spell Tags:**

Used by `CombatAI` for spell selection and by `SpellCaster` for status effect detection.

| Tag | AI Behavior | Status Effect |
|-----|-------------|---------------|
| `'damage'` | Selected as damage option | — |
| `'healing'` | Used when allies are below HP threshold | — |
| `'buff'` | Cast on highest-stat ally | — |
| `'control'` | Used when 2+ enemies (normal style) | — |
| `'aoe'` | Expected damage multiplied for multi-target | — |
| `'multi-target'` | Targets all enemies | — |
| `'debuff'` | — | — |
| `'ally'` | Targets allies instead of enemies | — |
| `'self'` | Targets caster | — |
| `'bonus-action'` | Can be cast as bonus action | — |
| `'ranged'` | Ranged spell | — |
| `'melee'` | Melee spell | — |
| `'charm'` | — | Charmed effect with `disadvantageOnAttackNonSource` |
| `'frighten'` | — | Frightened effect with `disadvantageOnAttack` + `disadvantageOnAbilityChecks` |
| `'stun'` | — | Stunned effect with `skipTurn` + `disadvantageOnDexSaves` + `speedZero` |
| `'paralyze'` | — | Paralyzed effect with `skipTurn` + `disadvantageOnDexSaves` + `speedZero` |
| `'restrain'` | — | Restrained effect with `disadvantageOnDexSaves` + `speedZero` |
| `'poison'` | — | Poisoned effect |
| `'blind'` | — | Blinded effect |
| `'deafen'` | — | Deafened effect |
| `'burn'` | — | Burning effect with per-turn fire damage |

#### InnateSpell (extends Spell)

> See [InnateSpell Interface](#innatespell-interface) under [SpellcastingGenerator](#spellcastinggenerator) for the full definition.

#### AbilityScores

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

The six ability scores with optional aliases.

| Property | Type | Description |
|----------|------|-------------|
| STR | number | Strength score |
| DEX | number | Dexterity score |
| CON | number | Constitution score |
| INT | number | Intelligence score |
| WIS | number | Wisdom score |
| CHA | number | Charisma score |
| strength | number? | Alias for STR (backward compatibility) |
| dexterity | number? | Alias for DEX (backward compatibility) |
| constitution | number? | Alias for CON (backward compatibility) |

### CharacterSheet

*Location:* *[src/core/types/Character.ts](../src/core/types/Character.ts)*

The complete D&D 5e character object. This is the core data structure returned by `CharacterGenerator.generate()`.

| Property | Type | Description |
|----------|------|-------------|
| name | string | Character name |
| race | Race | Character race |
| subrace | string? | Subrace (e.g., 'High Elf', 'Hill Dwarf') |
| class | Class | Character class |
| level | number | Current level (1-20 or uncapped) |
| ability_scores | AbilityScores | Base ability scores |
| ability_modifiers | AbilityScores | Calculated modifiers |
| proficiency_bonus | number | Proficiency bonus based on level |
| hp | { current, max, temp } | Hit points |
| armor_class | number | Armor class |
| initiative | number | Initiative bonus |
| speed | number | Speed in feet |
| skills | Record\<string, ProficiencyLevel\> | Skill proficiencies |
| saving_throws | Record\<Ability, boolean\> | Saving throw proficiencies |
| racial_traits | string[] | Racial trait IDs |
| class_features | string[] | Class feature IDs |
| spells | SpellSlots? | Spell slots and known spells (if applicable) |
| equipment | CharacterEquipment? | Equipment and inventory |
| appearance | CharacterAppearance? | Visual appearance details |
| xp | { current, next_level } | Experience points |
| seed | string | Generation seed (deterministic) |
| generated_at | string | Generation timestamp |
| gameMode | GameMode? | Progression rules (standard/uncapped) |
| pendingStatIncreases | number? | Number of pending stat increases awaiting selection |
| prestige_level | PrestigeLevel? | Track mastery prestige level (0-10, defaults to 0) |
| feature_effects | FeatureEffect[]? | Effects from features/traits |
| equipment_effects | EquipmentEffect[]? | Effects from equipped items |

### InventoryItem Variants

Three related types for equipment and inventory management.

| Type | Location | Description |
|------|----------|-------------|
| **InventoryItem** | *[src/core/generation/EquipmentGenerator.ts](../src/core/generation/EquipmentGenerator.ts)* | Basic inventory: name, quantity, equipped flag |
| **EnhancedInventoryItem** | *[src/core/types/Equipment.ts](../src/core/types/Equipment.ts)* | Adds: modifications, templateId, instanceId, tags (for enchantments, per-instance tracking, combat item filtering) |
| **CharacterEquipment** | *[src/core/types/Equipment.ts](../src/core/types/Equipment.ts)* | Container: weapons[], armor[], items[], totalWeight, equippedWeight |

**Key differences:**
- `InventoryItem` - Legacy/compatibility type
- `EnhancedInventoryItem` - Current standard with enchantment support
- `CharacterEquipment` - Character's complete inventory state

### CharacterAppearance

*Location:* *[src/core/generation/AppearanceGenerator.ts](../src/core/generation/AppearanceGenerator.ts)*

Visual appearance details for a character.

| Property | Type | Description |
|----------|------|-------------|
| body_type | 'slender' \| 'athletic' \| 'muscular' \| 'stocky' | Deterministic (from seed) |
| skin_tone | string | Deterministic (from seed) |
| hair_style | string | Deterministic (from seed) |
| hair_color | string | Deterministic (from seed) |
| eye_color | string | Deterministic (from seed) |
| facial_features | string[] | Deterministic (from seed) |
| primary_color | string? | Dynamic (from audio/visual) |
| secondary_color | string? | Dynamic (from audio/visual) |
| accent_color | string? | Dynamic (from audio/visual) |
| aura_color | string? | Dynamic (from audio/visual, magical classes only) |

### EnvironmentalContext

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

*Also known as: Environmental sensors, IRL sensors, real-world context*

Aggregated environmental sensor data that provides XP modifiers based on real-world conditions.

| Property | Type | Description |
|----------|------|-------------|
| geolocation | GeolocationData? | GPS position data |
| motion | MotionData? | Device motion/acceleration |
| weather | WeatherData? | Current weather conditions |
| biome | BiomeType? | Derived biome (12 types) |
| environmental_xp_modifier | number? | Composite XP multiplier (0.5-3.0) |
| timestamp | number | Unix timestamp |

**Biome types:** urban, forest, desert, mountain, valley, water, tundra, plains, jungle, swamp, taiga, savanna

### GeolocationData

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

GPS position and movement data.

| Property | Type | Description |
|----------|------|-------------|
| latitude | number | Latitude coordinate |
| longitude | number | Longitude coordinate |
| altitude | number \| null | Meters above sea level |
| accuracy | number | Accuracy in meters |
| heading | number \| null | Direction 0-360 degrees |
| speed | number \| null | Meters per second |
| timestamp | number | Unix timestamp |

### MotionData

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

Device motion and acceleration data from accelerometer/gyroscope.

| Property | Type | Description |
|----------|------|-------------|
| acceleration | {x, y, z} | Acceleration without gravity (m/s²) |
| accelerationIncludingGravity | {x, y, z} | Raw acceleration with gravity |
| rotationRate | {alpha, beta, gamma} | Rotation rates (degrees/second) |
| interval | number | Sample interval (ms) |
| timestamp | number | Unix timestamp |

### WeatherData

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

Current weather conditions from OpenWeatherMap API.

| Property | Type | Description |
|----------|------|-------------|
| temperature | number | Temperature in Celsius |
| humidity | number | Humidity percentage |
| pressure | number | Atmospheric pressure (hPa) |
| weatherType | string | Condition (Clear, Rain, Clouds, etc.) |
| windSpeed | number | Wind speed (m/s) |
| windDirection | number | Wind direction (degrees) |
| isNight | boolean | Based on sunrise/sunset |
| moonPhase | number | Moon phase 0.0-1.0 (new to full) |
| timestamp | number | Unix timestamp |

### ForecastData

*Also known as: Weather forecast*

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

Weather forecast data for future time periods.

| Property | Type | Description |
|----------|------|-------------|
| temperature | number | Forecast temperature (Celsius) |
| humidity | number | Forecast humidity (%) |
| pressure | number | Forecast pressure (hPa) |
| weatherType | string | Forecast condition |
| windSpeed | number | Forecast wind speed (m/s) |
| windDirection | number | Forecast wind direction (degrees) |
| timestamp | number | Current timestamp |
| forecastTime | Date | When forecast applies |
| probabilityOfPrecipitation | number | PoP 0.0-1.0 |

### Sensor Types

*Also known as: Sensor status, sensor health, sensor diagnostics*

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

| Type | Description |
|------|-------------|
| **SensorType** | 'geolocation' \| 'motion' \| 'weather' \| 'light' |
| **SensorHealthStatus** | 'healthy' \| 'degraded' \| 'failed' \| 'unknown' |

### Sensor Status & Monitoring

*Location:* *[src/core/types/Environmental.ts](../src/core/types/Environmental.ts)*

| Interface | Description |
|-----------|-------------|
| **PerformanceMetrics** | API call metrics (success/error counts, timing) |
| **PerformanceStatistics** | Computed stats (avg, min, max, success rate) |
| **SensorPermission** | Permission grant status per sensor |
| **SensorStatus** | Current health state (consecutive failures, retrying) |
| **SensorFailureLog** | Failure log entry with retry info |
| **SensorRetryConfig** | Retry policy (max retries, delays, backoff) |
| **SensorRecoveryNotification** | Status change notification |

### SevereWeatherAlert

*Also known as: Extreme weather, weather events*

*Location:* *[src/core/sensors/WeatherAPIClient.ts](../src/core/sensors/WeatherAPIClient.ts)*

Severe weather event that provides XP bonus.

| Property | Type | Description |
|----------|------|-------------|
| type | SevereWeatherType | Blizzard, Hurricane, Typhoon, Tornado, None |
| xpBonus | number | XP bonus 0.5-1.0 (50%-100%) |
| severity | 'moderate' \| 'high' \| 'extreme' | Alert severity level |
| message | string | Alert description |
| detectedAt | number | Detection timestamp |

**SevereWeatherType:** Blizzard, Hurricane, Typhoon, Tornado, None

### GamingContext

*Also known as: Game detection, gaming activity, Steam integration*

*Location:* *[src/core/types/Progression.ts](../src/core/types/Progression.ts)*

Steam gaming activity data.

| Property | Type | Description |
|----------|------|-------------|
| isActivelyGaming | boolean | Currently playing a game |
| platformSource | 'steam' \| 'none' | Detection platform |
| currentGame | object? | Current game info |
| currentGame.name | string | Game title |
| currentGame.source | 'steam' | Data source |
| currentGame.genre | string[]? | Game genres |
| currentGame.sessionDuration | number? | Minutes in current session |
| currentGame.partySize | number? | Multiplayer party size |
| totalGamingMinutes | number | Lifetime gaming while listening |
| gamesPlayedWhileListening | string[] | All games played |
| lastUpdated | number | Last check timestamp |

### Combat Types

*Location:* *[src/core/types/Combat.ts](../src/core/types/Combat.ts)*

Core D&D 5e-inspired turn-based combat type definitions.

*Also known as: Combat system, battle system, turn-based combat*

#### CombatInstance

State of an active combat encounter.

| Property | Type | Description |
|----------|------|-------------|
| `id` | string | Unique identifier |
| `combatants` | Combatant[] | All participants |
| `currentTurnIndex` | number | Current turn position |
| `roundNumber` | number | Current round |
| `environment?` | EnvironmentalContext | Optional environmental context |
| `history` | CombatAction[] | Action log |
| `isActive` | boolean | Whether combat is ongoing |
| `winner?` | Combatant | First surviving combatant on the winning side; `undefined` on draw |
| `winnerSide?` | `'player' \| 'enemy' \| 'draw'` | Which side won; set by `checkCombatStatus()`; `undefined` while combat is active |
| `startTime` | number | Combat start timestamp |
| `lastUpdated` | number | Last update timestamp |
| `metrics?` | Map<string, CombatantMetrics> | Per-combatant aggregate metrics (computed post-combat) |

#### Combatant

A character participating in combat.

| Property | Type | Description |
|----------|------|-------------|
| `id` | string | Unique ID within combat |
| `character` | CharacterSheet | The character |
| `initiative` | number | Initiative roll result |
| `currentHP` | number | Current hit points |
| `temporaryHP?` | number | Temp HP (absorbs damage first) |
| `statusEffects` | StatusEffect[] | Active conditions |
| `position?` | {x, y} | Tactical position |
| `isDefeated` | boolean | Defeated state |
| `actionUsed` | boolean | Action used this turn |
| `bonusActionUsed` | boolean | Bonus action used |
| `reactionUsed` | boolean | Reaction used |
| `spellSlots?` | Record<number, number> | Remaining slots by level |
| `concentratingOn?` | string | Name of the status effect this combatant is concentrating on; cleared when concentration is broken or the effect expires |
| `legendaryActionsRemaining?` | number | Legendary action points remaining this round (3/round for bosses, reset at start of each new round); undefined for non-boss combatants |
| `legendaryResistancesRemaining?` | number | Legendary resistances remaining today (per-day resource, not reset per round); undefined for non-boss combatants |

#### CombatAction

An action taken during combat.

| Property | Type | Description |
|----------|------|-------------|
| `type` | ActionType | `'attack' | 'spell' | 'dodge' | 'dash' | 'disengage' | 'help' | 'hide' | 'ready' | 'flee' | 'useItem' | 'legendaryAction' | 'statusEffectTick'` |
| `actor` | Combatant | Who performed the action |
| `target?` | Combatant | Single target |
| `targets?` | Combatant[] | Multiple targets |
| `attack?` | Attack | Attack data |
| `spell?` | Spell | Spell data |
| `result?` | CombatActionResult | Outcome |
| `item?` | Equipment | Item used (when `type = 'useItem'`) |
| `legendaryAction?` | LegendaryAction | Legendary action executed (when `type = 'legendaryAction'`) |

**Action Type Details:**

| Type | Description |
|------|-------------|
| `'attack'` | Weapon or unarmed attack |
| `'spell'` | Spell casting (consumes slot for leveled spells) |
| `'dodge'` | Dodge action (disadvantage on attacks against this combatant) |
| `'dash'` | Double movement speed |
| `'disengage'` | No opportunity attacks when moving |
| `'help'` | Give advantage to an ally's next attack |
| `'hide'` | Hide action (stealth check) |
| `'ready'` | Ready an action to trigger later |
| `'flee'` | Leave combat (requires `allowFleeing: true`) |
| `'useItem'` | Use an item from inventory. Consumes one quantity (removes at 0). Only items with `'healing'` or `'consumable'` tags are considered by CombatAI. |
| `'legendaryAction'` | Boss legendary action (spends action points) |
| `'statusEffectTick'` | Status effect processing (duration decrement, expiration, concentration break, start-of-turn damage) |

#### StatusEffect

Temporary condition affecting a combatant. Supports mechanical enforcement via `StatusEffectMechanics` — conditions like Charmed, Frightened, Stunned, Prone, and Burning are automatically enforced by the combat engine (advantage/disadvantage, damage, skip turn, etc.).

*Also known as: Condition, debuff, buff*

| Property | Type | Description |
|----------|------|-------------|
| `name` | string | Effect name (e.g., "Charmed", "Frightened", "Burning") |
| `description` | string | Effect description |
| `duration` | number | Rounds remaining (decremented each turn; removed when ≤ 0) |
| `source?` | string | Which combatant applied it |
| `hasConcentration?` | boolean | Requires concentration |
| `damage?` | number | Per-turn damage dealt at start of affected combatant's turn (e.g., Burning) |
| `damageType?` | DamageType | Damage type for the per-turn damage (e.g., "fire", "poison") |
| `mechanicalEffects?` | StatusEffectMechanics | Mechanical enforcement flags — see below |

**StatusEffectMechanics Interface:**

Optional flags that control automatic combat behavior. The engine checks these flags during attacks, saving throws, turn processing, and damage resolution.

| Property | Type | Description |
|----------|------|-------------|
| `disadvantageOnAttack?` | boolean | Disadvantage on all attack rolls (Frightened, general) |
| `disadvantageOnAttackNonSource?` | boolean | Disadvantage on attacks against non-source targets (Charmed) |
| `disadvantageOnAbilityChecks?` | boolean | Disadvantage on ability checks (Frightened) |
| `advantageOnMeleeAttackAgainst?` | boolean | Melee attacks have advantage against this combatant (Prone) |
| `advantageOnRangedAttackAgainst?` | boolean | Ranged attacks have advantage against this combatant (Prone) |
| `disadvantageOnDexSaves?` | boolean | Disadvantage on DEX saving throws (Stunned, Restrained) |
| `speedZero?` | boolean | Movement speed reduced to 0 (Paralyzed, Restrained) |
| `skipTurn?` | boolean | Combatant's turn is automatically skipped (Stunned, Unconscious) |
| `damageImmunity?` | DamageType | Immunity to a specific damage type |
| `damageResistance?` | DamageType | Resistance to a specific damage type (halved damage) |
| `damageVulnerability?` | DamageType | Vulnerability to a specific damage type (double damage) |

#### TreasureConfig

Configuration for custom combat loot rewards.

*Also known as: Loot config, rewards*

*Location:* *[src/core/types/Combat.ts](../src/core/types/Combat.ts)*

| Property | Type | Description |
|----------|------|-------------|
| `gold?` | number \| `{ min: number; max: number }` | Fixed amount, or range for seeded RNG (inclusive) |
| `items?` | any[] | Custom items to award |

#### Additional Combat Types

*Location:* *[src/core/types/Combat.ts](../src/core/types/Combat.ts)*

| Type | Description |
|------|-------------|
| `CombatActionResult` | Outcome of a combat action (success, roll, damage) |
| `AttackRoll` | Attack roll result (d20, bonus, hit/miss, damageScale) |
| `DamageRoll` | Damage roll result (dice, rolls, total, baseDamage, weaponRoll) — uses STR-based formula: `max(1, max(0, STR - AC) + max(1, floor(dice/4)))` |
| `SpellCastResult` | Spell casting outcome (success, save DC, effects) |
| `CombatResult` | Final combat result (winner, winnerSide, XP, treasure) — see below |
| `CombatConfig` | Combat configuration options (environment, music, tactical, treasure, hitMode) |
| `HitMode` | Hit resolution mode: `'dnd'` (classic AC threshold) or `'scaled'` (AC reduces damage) |
| `TreasureConfig` | Custom loot rewards (fixed gold, range, items) |

**CombatResult Interface:**

Final combat result produced by `getCombatResult()`.

*Location:* *[src/core/types/Combat.ts](../src/core/types/Combat.ts)*

| Property | Type | Description |
|----------|------|-------------|
| `winner?` | Combatant | First surviving combatant on the winning side; `undefined` on draw |
| `winnerSide` | `'player' \| 'enemy' \| 'draw'` | Which side won; `'draw'` for mutual kills or max-turns-reached |
| `xp` | number | Total XP awarded (CR-based via `getXPForCR()` for each defeated enemy) |
| `treasure` | TreasureConfig | Loot rewards |
| `roundsElapsed` | number | Total rounds the combat lasted |
| `description` | string | Human-readable result description |

**CombatInstance Updates:**

The `CombatInstance` interface (see [CombatInstance](#combatinstance)) also has the following addition:

| Property | Type | Description |
|----------|------|-------------|
| `winnerSide?` | `'player' \| 'enemy' \| 'draw'` | Set by `checkCombatStatus()` when combat ends; `undefined` while combat is active |
| `metrics?` | Map<string, CombatantMetrics> | Per-combatant aggregate metrics (computed by `CombatMetricsTracker` after combat ends) |

#### Combat Helper Types

**InitiativeResult**

*Location:* *[src/core/combat/InitiativeRoller.ts](../src/core/combat/InitiativeRoller.ts)*

| Property | Type | Description |
|----------|------|-------------|
| `combatant` | Combatant | The combatant |
| `d20Roll` | number | d20 roll |
| `dexModifier` | number | DEX modifier |
| `initiativeTotal` | number | Total initiative |

**AttackResult**

*Location:* *[src/core/combat/AttackResolver.ts](../src/core/combat/AttackResolver.ts)*

| Property | Type | Description |
|----------|------|-------------|
| `attacker` | Combatant | The attacker |
| `target` | Combatant | The target |
| `attack` | Attack | Attack used |
| `attackRoll` | AttackRoll | Roll result |
| `damageRoll?` | DamageRoll | Damage rolled |
| `hpAfterDamage?` | number | Target HP after damage |
| `description` | string | Result description |

**AttackSimulationResult**

*Location:* *[src/core/combat/AttackResolver.ts](../src/core/combat/AttackResolver.ts)*

| Property | Type | Description |
|----------|------|-------------|
| `iterations` | number | Number of attacks simulated |
| `totalHits` | number | Count of hits (excluding misses) |
| `totalMisses` | number | Count of misses |
| `totalCrits` | number | Count of critical hits |
| `hitRate` | number | Hit percentage (0–100) |
| `critRate` | number | Critical hit percentage (0–100) |
| `missRate` | number | Miss percentage (0–100) |
| `averageDamage` | number | Mean damage across all iterations |
| `maxDamage` | number | Highest single-hit damage observed |
| `distribution` | Array\<{ damage, count, percentage }\> | Sorted damage buckets from 0 (misses) upward |

**SpellSlots**

*Location:* *[src/core/generation/SpellManager.ts](../src/core/generation/SpellManager.ts)*

| Property | Type | Description |
|----------|------|-------------|
| `spell_slots` | Record<number, {total, used}> | Slots by level |
| `known_spells` | string[] | Known spell names |
| `cantrips` | string[] | Cantrip names |

#### Damage Types

*Also known as: Damage categories, element types*

Physical: `slashing` | `piercing` | `bludgeoning`

Elemental: `fire` | `cold` | `lightning` | `thunder` | `poison` | `acid`

Magical: `necrotic` | `radiant` | `psychic` | `force`

#### Saving Throw Abilities

*Also known as: Save abilities, saves, saving throws*

`strength` | `dexterity` | `constitution` | `intelligence` | `wisdom` | `charisma`

---

### Utilities

#### Hashing & Seeds

*Location:* *[src/utils/hash.ts](../src/utils/hash.ts)*

Functions for deterministic seed generation and hashing from blockchain data.

| Function | Returns | Description |
|----------|---------|-------------|
| `generateSeed(chain, address, id)` | `string` | Creates a unique seed string from blockchain identifiers |
| `hashSeedToFloat(seed)` | `number` | Float in range [0.0, 1.0) |
| `hashSeedToInt(seed, min, max)` | `number` | Integer in range [min, max) |
| `deriveSeed(baseSeed, suffix)` | `string` | Creates derived seed by appending suffix to base seed |

#### SeededRNG

*Location:* *[src/utils/random.ts](../src/utils/random.ts)*

Deterministic random number generator for reproducible results. The same seed always produces the same sequence of random values.

| Method | Returns | Description |
|--------|---------|-------------|
| `constructor(seed)` | - | Creates a new RNG with the given seed string |
| `random()` | `number` | Float in range [0.0, 1.0) |
| `randomInt(min, max)` | `number` | Integer in range [min, max) - min inclusive, max exclusive |
| `randomChoice(array)` | `T` | Random element from the array |
| `weightedChoice(choices)` | `T` | Element from weighted choices - takes `[[value, weight], ...]` tuples |
| `shuffle(array)` | `T[]` | New array with elements in random order |
| `reset()` | `void` | Resets the internal counter to 0 (restarts sequence from seed) |

**Validation Schemas**

*Also known as: Zod schemas, runtime validators, type validation*

*Location:* *[src/utils/validators.ts](../src/utils/validators.ts)*

Zod schemas for runtime type validation. Use `safeParse()` for validation.

| Schema | Validates |
|--------|-----------|
| `PlaylistTrackSchema` | Track metadata with chain-specific validation (AR: tx_id, others: token_address + token_id) |
| `ServerlessPlaylistSchema` | Complete playlist structure (metadata + tracks array) |
| `MixConditionSchema` | Mix condition (`{ type, value }`, both strings) |
| `MixInfoSchema` | Alternate mix (name, optional uri and mime_type, conditions array) |
| `StemInfoSchema` | Stem (name, optional uri and mime_type) |
| `AudioProfileSchema` | Audio analysis (frequency, color palette, analysis metadata) |
| `AbilityScoresSchema` | All six ability scores (STR, DEX, CON, INT, WIS, CHA) in range 1-20 |
| `CharacterSheetSchema` | Complete character sheet (abilities, HP, skills, equipment, appearance, XP) |

#### Logging

*Location:* *[src/utils/logger.ts](../src/utils/logger.ts)*

Centralized logging utility with configurable log levels and diagnostic modes.

**Log Levels**

| Level | Value | Description |
|-------|-------|-------------|
| `DEBUG` | 0 | Detailed debugging information |
| `INFO` | 1 | General operational information (default) |
| `WARN` | 2 | Warning conditions that should be addressed |
| `ERROR` | 3 | Error conditions that need attention |
| `NONE` | 4 | Disable all logging |

**Method Reference**

| Method | Returns | Description |
|--------|---------|-------------|
| `Logger.for(context)` | `Logger` | Creates a named logger instance for a class/module |
| `createLogger(context)` | `Logger` | Convenience function equivalent to `Logger.for()` |
| `debug(message, data?)` | `void` | Log debug message (most verbose) |
| `info(message, data?)` | `void` | Log info message (general operational info) |
| `warn(message, data?)` | `void` | Log warning message (potential issues) |
| `error(message, data?)` | `void` | Log error message (errors needing attention) |
| `Logger.setLevel(level)` | `void` | Set minimum log level to display (default: INFO) |
| `Logger.getLevel()` | `LogLevel` | Get current global log level |
| `Logger.configure(config)` | `void` | Configure logger globally (level, timestamps, handler) |
| `Logger.addSink(sink)` | `() => void` | Register a `LogSink` that receives entries additively (console unaffected); returns unsubscribe. `sink.contexts` filters by context, `sink.replay` replays buffered status events on attach |
| `Logger.removeSink(sink)` | `void` | Remove a previously registered sink |
| `Logger.getEventHistory()` | `LogEntry[]` | Snapshot of the last 100 status-event entries — covers events that fired before any sink attached |
| `status(event, message, data?, level?)` | `void` | Emit a structured `StatusEvent`: always reaches sinks regardless of level, console leg keeps the standard level gate |
| `Logger.reset()` | `void` | Reset to default configuration (also clears sinks and event history) |
| `Logger.enableVerbose()` | `void` | Enable verbose mode (sets level to DEBUG) |
| `Logger.disableVerbose()` | `void` | Disable verbose mode (sets level to INFO) |
| `Logger.setVerbose(enabled)` | `void` | Set verbose mode on/off |
| `Logger.isVerbose()` | `boolean` | Check if verbose mode is enabled |
| `Logger.enableDiagnosticMode()` | `void` | Enable diagnostic mode (maximum verbosity) |
| `Logger.disableDiagnosticMode()` | `void` | Disable diagnostic mode |
| `Logger.isDiagnosticMode()` | `boolean` | Check if diagnostic mode is enabled |

Status events (`logger.status()` / sinks) carry structured progress from long-running flows — the Arweave gateway resolution chain emits every step (`gateway.probe.start`, `gateway.probe.result`, `gateway.chain.resolved`, …) and model fetching emits `model.fetch`. See [GATEWAY_RESOLUTION.md](features/core/GATEWAY_RESOLUTION.md) → Status Events for the subscription example and the full event contract.

**Types**

*Location:* *[src/utils/logger.ts](../src/utils/logger.ts)*

| Type | Description |
|------|-------------|
| `LogEntry` | Single log entry structure (timestamp, level, context, message, data, optional `event`) |
| `LoggerConfig` | Configuration options (level, includeTimestamp, includeContext, customHandler) |
| `StatusEvent` | Structured progress event carried on `LogEntry.event` — kind, phase, step/stepTotal, gateway, gatewayUrl, txId, correlationId, attempt/attemptTotal, elapsedMs/totalElapsedMs, result, reason, modelUrl, delayMs |
| `LogSink` | Sink registration for `Logger.addSink` — optional id/contexts/replay plus `handle(entry)` |

#### ImageValidator

*Location:* *[src/core/utils/ImageValidator.ts](../src/core/utils/ImageValidator.ts)*

*Also known as: Image URL validator, icon validator, image field validation*

Validates icon and image URL fields for all entity types. Ensures URLs follow allowed formats before storage.

**Valid URL Prefixes:** `http://`, `https://`, `/`, `assets/`

| Function | Returns | Description |
|----------|---------|-------------|
| `isValidImageUrl(url)` | `boolean` | Check if URL string is a valid format |
| `validateImageUrl(value, fieldName)` | `ImageValidationResult` | Validate single image field (returns errors array) |
| `validateImageFields(obj)` | `string[]` | Validate both icon and image fields on an object |
| `getValidImagePrefixes()` | `ReadonlyArray<string>` | Get list of valid URL prefixes |

**Types**

| Type | Description |
|------|-------------|
| `ImageValidationResult` | Validation result with `valid: boolean` and `errors: string[]` |

#### Sensor Dashboard

*Location:* *[src/utils/sensorDashboard.ts](../src/utils/sensorDashboard.ts)*

Diagnostic tool for visual console output during development and debugging. Displays sensor status, health indicators, cache statistics, performance metrics, and recent failures.

**Functions**

| Function | Description |
|----------|-------------|
| `displayEnvironmentalDiagnostics(diagnostics, config?)` | Displays environmental sensor dashboard (GPS, motion, weather sensors) |
| `displayGamingDiagnostics(diagnostics, config?)` | Displays gaming platform sensor dashboard (Steam) |
| `displaySystemDashboard(data, config?)` | Displays combined system dashboard with health summary |

**Types**

*Location:* *[src/utils/sensorDashboard.ts](../src/utils/sensorDashboard.ts)*

| Type | Description |
|------|-------------|
| `DashboardConfig` | Configuration options (useColors, compact, showTimestamp, maxFailures) |

---

### Game Data Reference

*Location:* *[src/utils/constants.ts](../src/utils/constants.ts)*

*Also known as: Game constants, RPG data, D&D 5e data*

D&D 5e-inspired game constants for races, classes, XP, spells, and equipment.

#### Available Races (`ALL_RACES`)

*Also known as: Character races, playable races*

Human, Elf, Dwarf, Halfling, Dragonborn, Gnome, Half-Elf, Half-Orc, Tiefling

#### Available Classes (`ALL_CLASSES`)

*Also known as: Character classes, job classes, professions*

Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, Wizard

#### Data Structures

*Also known as: Game databases, constant data*

| Constant | Description | Source |
|----------|-------------|--------|
| `RACE_DATA` | Ability bonuses, speed, traits for each race | *[src/utils/constants.ts](../src/utils/constants.ts)* |
| `CLASS_DATA` | Hit dice, saving throws, skill options for each class | *[src/utils/constants.ts](../src/utils/constants.ts)* |
| `XP_THRESHOLDS` | Level (1-20) to XP required mapping | *[src/utils/constants.ts](../src/utils/constants.ts)* |
| `SPELL_DATABASE` | D&D 5e spells with details | *[src/utils/constants.ts](../src/utils/constants.ts)* |
| `DEFAULT_EQUIPMENT` | Weapons, armor, items stats (201 items) | *[src/utils/equipmentConstants.ts](../src/utils/equipmentConstants.ts)* |
| `MAGIC_ITEMS` | Example magic items (34 items) | *[src/utils/equipmentConstants.ts](../src/utils/equipmentConstants.ts)* |
| `ITEM_CREATION_TEMPLATES` | Templates for enchanting equipment (9 templates) | *[src/utils/equipmentConstants.ts](../src/utils/equipmentConstants.ts)* |
| `ENCHANTMENT_LIBRARY` | All enchantments and curses organized by category | *[src/utils/equipmentConstants.ts](../src/utils/equipmentConstants.ts)* |
| `CLASS_STARTING_EQUIPMENT` | Starting equipment by class (12 classes) | *[src/utils/equipmentConstants.ts](../src/utils/equipmentConstants.ts)* |

#### Helper Functions

*Location:* *[src/utils/constants.ts](../src/utils/constants.ts)*

*Also known as: Data lookup functions, game data getters*

Retrieves data from default constants and custom extensions registered via ExtensionManager.

| Function | Parameters | Returns | Description |
|----------|------------|---------|-------------|
| `getRaceData()` | `race: string` | `RaceDataEntry \| undefined` | Race data (default or custom) |
| `getClassData()` | `className: string` | `ClassDataEntry \| undefined` | Class data with template inheritance support |
| `getClassSpellList()` | `className: string` | Spell list object \| undefined | Cantrips and spells by level |
| `getSpellSlotsForClass()` | `className: string`, `characterLevel: number` | `Record<number, number> \| undefined` | Spell slots per level for class |
| `getClassStartingEquipment()` | `className: string` | Equipment object \| undefined | Weapons, armor, items |

#### Type Definitions

**RaceDataEntry**

*Location:* *[src/utils/constants.ts](../src/utils/constants.ts)* (31-43)

*Also known as: Race definition, racial stats*

| Property | Type | Description |
|----------|------|-------------|
| `ability_bonuses` | `Partial<Record<Ability, number>>` | Ability score bonuses granted |
| `speed` | `number` | Base walking speed in feet |
| `traits` | `string[]` | Racial trait names/IDs |
| `subraces` | `string[]` (optional) | Available subraces |
| `icon` | `string` (optional) | Icon URL for small UI display |
| `image` | `string` (optional) | Image URL for larger display |

**ClassDataEntry**

*Location:* *[src/utils/constants.ts](../src/utils/constants.ts)* (243-342)

*Also known as: Class definition, job stats*

| Property | Type | Description |
|----------|------|-------------|
| `primary_ability` | `Ability` | Primary ability score |
| `hit_die` | `number` | Hit die size |
| `saving_throws` | `Ability[]` | Saving throw proficiencies |
| `is_spellcaster` | `boolean` | Whether class can cast spells |
| `skill_count` | `number` | Number of skills to choose |
| `available_skills` | `string[]` | Available skills (includes custom) |
| `has_expertise` | `boolean` | Whether class has expertise |
| `expertise_count` | `number` (optional) | Number of expertise choices |
| `baseClass` | `Class` (optional) | Base class for template inheritance |
| `audio_preferences` | `object` (optional) | Audio preferences for affinity |
| `icon` | `string` (optional) | Icon URL for small UI display |
| `image` | `string` (optional) | Image URL for larger display |

**Template Inheritance:** Custom classes with `baseClass` inherit properties from base D&D 5e classes. Custom properties override base properties. `available_skills` replaces (not merges) the base list.

#### Prerequisites

*Also known as: Requirements, conditions*

Skills, spells, and features can have prerequisites: base skills/spells/features, ability scores, minimum level, class/race requirements, or custom conditions.

**See [features/PREREQUISITES.md](features/game/PREREQUISITES.md)** for complete guide and examples.

#### Type Helper Functions

*Also known as: Type guards, type converters*

| Function | Parameters | Returns | Description |
|----------|------------|---------|-------------|
| `asClass()` | `value: string` | `Class` | Brands string as Class type for custom registration |
| `isValidClass()` | `value: string` | `boolean` | Type guard for valid class (default or custom) |

---

## Core Modules

### PlaylistParser

*Location:* *[src/core/parser/PlaylistParser.ts](../src/core/parser/PlaylistParser.ts)*

Converts raw JSON data (Arweave) into standardized `ServerlessPlaylist` objects.

#### Class: `PlaylistParser`

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `async parse(data: RawArweavePlaylist)` | `Promise<ServerlessPlaylist>` | Parses raw playlist data into ServerlessPlaylist with metadata and track array |

**Options:**

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `validateAudioUrls` | boolean | `false` | Perform HEAD request to verify audio URLs exist |
| `strict` | boolean | `false` | Throw errors on invalid tracks instead of skipping |
| `audioUrlValidationTimeout` | number | `5000` | Timeout in milliseconds for audio URL validation (prevents hanging) |
| `resolveImageUrls` | boolean | `false` | Resolve Arweave image URLs to working gateways during parsing |

#### Helper: `MetadataExtractor`

*Location:* *[src/core/parser/MetadataExtractor.ts](../src/core/parser/MetadataExtractor.ts)*

*Also known as: Metadata parser, field extractor*

Extracts metadata fields from playlist track data. All methods are static.

| Method | Returns | Description |
|--------|---------|-------------|
| `static extractAudioUrl(data)` | `string \| null` | Extracts audio URL with priority: mp3_url > lossy_audio > audio_url > lossless_audio > animation_url > audio > multimedia_url |
| `static extractAudioUrlLossless(data)` | `string \| null` | Extracts lossless audio URL with priority: lossless_audio > wav_url > flac_url |
| `static extractImageUrl(data)` | `string \| null` | Extracts image URL from flat fields (image_small > image > image_large > image_thumb > image_url > image_uri > image_preview), then nested paths (artwork.uri > artwork.large > artwork.small > artwork.thumb > artwork.still > project.artwork.uri > primaryMedia.uri) |
| `static extractImageSource(data)` | `ExtractedImageSource \| null` | Same chain as extractImageUrl, but returns `{ url, field }` naming the field that won (for provenance UIs) |
| `static extractImageThumbUrl(data)` | `string \| null` | Extracts thumbnail URL with priority: image_thumb_url > image_thumb > artwork.thumb |
| `static extractAlbumImageUrl(data)` | `string \| null` | Extracts the album/cover artwork with album-scoped priority: image_album > artwork.uri > artwork.large/small/thumb/still > body.artwork.info.uri > project.artwork.uri > image_album_small > image_album_thumb, then the full extractImageUrl chain as fallback |
| `static extractAlbumImageSource(data)` | `ExtractedImageSource \| null` | Same chain as extractAlbumImageUrl, but returns `{ url, field }` naming the field that won |
| `static extractArtistImageUrl(data)` | `string \| null` | Extracts the artist identity image (avatar) with priority: artist_avatar_uri > artist_avatar > artist_avatar_preview > image_artist_large > image_artist > image_artist_small > image_artist_thumb > creator_thumbnail > attributes.artist_avatar (object + OpenSea trait) > artist.image/avatar nested object. Never returns track cover art; `artist_hero_*` is excluded (banner, not avatar) |
| `static extractArtistImageSource(data)` | `ExtractedImageSource \| null` | Same chain as extractArtistImageUrl, but returns `{ url, field }` naming the field that won |
| `static extractTitle(data)` | `string \| null` | Extracts name/title with priority: name > title |
| `static extractArtist(data)` | `string \| null` | Extracts artist with priority: artist > created_by > minter |
| `static extractGenre(data)` | `string` | Extracts genre from string, array (first element), or OpenSea attributes with "Genre" trait_type |
| `static extractDescription(data)` | `string \| null` | Extracts track description with priority: description > track_description > desc > blurb, then OpenSea "Description" trait, then a breadth-first deep search for the shallowest /description/i key (arrays skipped) |
| `static extractAlbum(data)` | `string \| null` | Extracts the album NAME with priority: album > albumTitle > album_name flat fields > an exact-case-insensitive `Album` flat key > OpenSea traits matching /album/i ('Album': 'value') > a deep search scoped to the `album` object when it is an object (title/name) > a deep search scoped to a RECORD-SHAPED `project` object (one carrying artwork or a type — the Contract Wizard LP shape, where project.title is the album title). Title-only projects are excluded: their project.title is the track's own name. Returns null when no album-shaped string exists |
| `static extractAlbumDescription(data)` | `string \| null` | Extracts album description with priority: album_description > albumDescription, then a search scoped to the `album` object when it is an object (description/liner/notes) |
| `static extractArtistDescription(data)` | `string \| null` | Extracts artist description with priority: artist_description > artistDescription > artist_bio > artistBio, then OpenSea attributes (artist_bio / artistBio / artist_description / artistDescription / bio / about traits), then a search scoped to the `artist` object when it is an object (description/bio/about) |
| `static extractArtistSocials(data)` | `Record<string, string> \| null` | Extracts artist social links (platform → URL, display order per SOCIAL_KEYS) with priority: artist_socials / artistSocials / artist_links / artistLinks maps > artist-prefixed flat fields (artist_external_url and artist_link fold into website; artist_website, artistTwitter, etc. keyed by vocabulary) > OpenSea vocabulary traits (case-insensitive; Twitter/@handles fold into an `x` profile URL) > a breadth-first collect scoped to the `artist` object (artist.website, artist.socials.twitter, …; shallowest occurrence wins per key). website / external_url / external_link share one website slot, first defined wins. Values must be http(s) URLs (x/twitter also accepts @handles); returns null when nothing social-shaped exists |
| `static parseMetadata(metadata)` | `Record<string, unknown> \| null` | Parses metadata string to JSON object with error handling |
| `static convertAttributes(attributes)` | `Record<string, string \| number> \| null` | Converts OpenSea-style attributes array to key-value object |

### Playlist Utilities

*Location:* *[src/utils/playlistUtils.ts](../src/utils/playlistUtils.ts)*

Simple functions that return arrays of basic data from playlists. Works with both parsed (`ServerlessPlaylist`) and raw (`RawArweavePlaylist`) formats.

#### Array Extraction Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `getAudioUrls(playlist)` | `string[]` | All audio URLs from tracks |
| `getImageUrls(playlist)` | `string[]` | All image URLs from tracks |
| `getTrackTitles(playlist)` | `string[]` | All track titles |
| `getArtists(playlist)` | `string[]` | All artist names |
| `getGenres(playlist)` | `string[]` | Unique genres (sorted alphabetically) |
| `getTags(playlist)` | `string[]` | Unique tags (sorted, lowercased) |
| `getTotalDuration(playlist)` | `number` | Total duration in seconds |
| `getTrackCount(playlist)` | `number` | Number of tracks |

#### Object Extraction Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `getTracks(playlist)` | `SimpleTrack[]` | Simplified objects: `{ title, artist, description?, audio_url, audio_url_lossless?, image_url, image_thumb_url?, audio_ipfs_hash?, artwork_ipfs_hash?, mint_function?, mint_price?, mint_snapshot_time?, mint_token?, selected_mix? }` — a pinned entry's audio URLs point at its pinned mix |
| `getFullTracks(playlist)` | `object[]` | All available track data as plain objects; raw input gets the entry's pin applied, matching parsed input |

#### VRM Extraction Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `getVRMs(playlist)` | `string[]` | VRM URLs from tracks that have the optional `vrm` field |
| `getVRMTracks(playlist)` | `VRMTrack[]` | Track objects with VRM data: `{ title, artist, description?, audio_url, audio_url_lossless?, image_url, image_thumb_url?, vrm }` |

#### Mix Extraction Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `getMixes(playlist)` | `MixInfo[]` | All mixes across tracks, flattened |
| `getMixTracks(playlist)` | `MixTrackInfo[]` | Track objects with mix data: `{ title, artist, description?, audio_url, audio_url_lossless?, image_url, selected_mix?, mixes }` — the entry's pin applied on parsed and raw input alike |

#### Types

*Location:* *[src/utils/playlistUtils.ts](../src/utils/playlistUtils.ts)*

| Type | Description |
|------|-------------|
| `PlaylistInput` | Union of `ServerlessPlaylist` or `RawArweavePlaylist` |
| `SimpleTrack` | Simplified track: `{ title, artist, description?, audio_url, audio_url_lossless?, image_url, image_thumb_url?, audio_ipfs_hash?, artwork_ipfs_hash?, mint_function?, mint_price?, mint_snapshot_time?, mint_token?, selected_mix? }` |
| `VRMTrack` | Track with VRM: `{ title, artist, description?, audio_url, audio_url_lossless?, image_url, image_thumb_url?, vrm }` |
| `MixTrackInfo` | Track with mixes: `{ title, artist, description?, audio_url, audio_url_lossless?, image_url, selected_mix?, mixes }` |

*For usage examples, see [USAGE_IN_OTHER_PROJECTS.md](USAGE_IN_OTHER_PROJECTS.md#playlist-utilities).*

### Track Extras

*Location:* *[src/core/parser/TrackExtras.ts](../src/core/parser/TrackExtras.ts)*

*Also known as: Stems and mixes, track extras, mix conditions*

Extracts stem tracks and alternate mixes from parsed track metadata, and evaluates mix conditions against environmental sensor data and app state.

For supported condition types, usage examples, and the full workflow, see [PLAYLIST_PARSING.md — Track Extras](features/core/PLAYLIST_PARSING.md#track-extras-stems-mixes-and-conditions).

#### Types

| Type | Description |
|------|-------------|
| `TrackExtrasInfo` | `{ hasExtras, stems?, mixes?, vrm?, lyrics?, visualizer?, video?, merch?, credits?, midi?, step_mania?, clone_hero?, external_url? }` |
| `StemInfo` | `{ name, uri?, mime_type? }` |
| `MixCondition` | `{ type, value }` |
| `MixInfo` | `{ name, uri?, mime_type?, conditions[] }` |
| `SelectedMixInfo` | `{ name, audio_url?, audio_url_lossless? }` |
| `MixGroup` | `{ name, mixes[] }` |
| `LyricsInfo` | `{ text? }` |
| `MediaAssetInfo` | `{ mime_type?, uri? }` |
| `MerchInfo` | `{ mime_type?, type?, uri? }` |
| `CreditInfo` | `{ name, credit }` |
| `ConditionEvaluationResult` | `{ type, value, met, reason }` |
| `MixEvaluationResult` | `{ mix, conditions[], allMet, unmetConditions[] }` |
| `AppState` | `{ playCount?, isFavorite?, userBirthday? }` |
| `EvaluationContext` | `{ environment?: EnvironmentalContext, appState?: AppState }` — see [EnvironmentalContext](#environmentalcontext) |

#### Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `getTrackMetadata(track)` | `Record<string, unknown> \| null` | Full raw parsed metadata (access any field beyond standard extractions) |
| `getTrackExtras(metadata)` | `TrackExtrasInfo` | Summary of available extras: stems, mixes, media assets (lyrics, visualizer, video, vrm, merch), credits, game charts (midi, step_mania, clone_hero), external link |
| `resolveSelectedMix(wrapperMix, attributes, mixes)` | `SelectedMixInfo \| null` | Which mix a playlist entry plays: wrapper `selected_mix` with legacy attribute fallback, `default` = unpinned, exact case-sensitive match, lossy/lossless pair split into `audio_url` + `audio_url_lossless` |
| `evaluateMixConditions(extras, context?)` | `MixEvaluationResult[]` | Evaluates all mixes' conditions against current environment and app state |
| `findMixByName(mixes, name, options?)` | `MixInfo \| null` | Tolerant mix lookup — case-insensitive, trimmed, alias-aware; `aliases: false` for exact names; `prefer` picks the master when a name ships twice |
| `getPreferredMixByQuality(namedMixes, prefer?)` | `MixInfo \| null` | Picks the mp3 (lossy) or wav/flac (lossless) master among same-named mixes |
| `getUniqueMixes(mixes)` | `MixGroup[]` | Groups a track's mixes by name, one group per distinct name |
| `resolveMixUrl(mix, options?)` | `Promise<string \| null>` | Resolves a mix to a playable URL — gateway resolution plus the metadata-JSON indirection; null when no uri or resolution fails |
| `selectMix(track, mixName, options?)` | `Promise<PlaylistTrack \| null>` | The consumer-side pin: a copy of the track with audio URLs swapped to the chosen mix and `selected_mix` set; null on no match or unmet conditions |

### IPFS URL Utilities

*Location:* *[src/utils/ipfsUtils.ts](../src/utils/ipfsUtils.ts)*

*Also known as: IPFS resolver, IPFS detection*

Detects IPFS URLs across multiple formats (native scheme, gateway URLs, subdomain) and resolves them to a specific gateway host.

For supported URL formats, known gateway hosts, and usage examples, see [GATEWAY_RESOLUTION.md — IPFS URL Utilities](features/core/GATEWAY_RESOLUTION.md#ipfs-url-utilities).

#### Constants

| Export | Type | Description |
|--------|------|-------------|
| `KNOWN_IPFS_GATEWAY_HOSTS` | `readonly string[]` | Recognized IPFS gateway hostnames (exact or subdomain match) |
| `DEFAULT_IPFS_GATEWAY` | `string` | Gateway host used by `resolveIPFSLink` when none specified |

#### Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `isIPFS(url)` | `boolean` | Whether a URL is an IPFS URL (native scheme, gateway, or subdomain) |
| `extractIPFSPath(url)` | `string \| null` | Extracts CID + path from any recognized IPFS URL format |
| `resolveIPFSLink(url, optionsOrGateway?)` | `string \| undefined` | Resolves IPFS URL to specified gateway; accepts string gateway host or `ResolveIPFSOptions` with `preserveOriginalGateway` |

### AudioAnalyzer

*Location:* *[src/core/analysis/AudioAnalyzer.ts](../src/core/analysis/AudioAnalyzer.ts)*

*Also known as: Audio fingerprinting, frequency analysis, sonic analyzer*

Extracts sonic fingerprints from audio files using Web Audio API. Analyzes frequency bands (bass, mid, treble dominance) for character generation.

#### Constructor Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `includeAdvancedMetrics` | boolean | `false` | Calculate spectral_centroid, spectral_rolloff, zero_crossing_rate |
| `sampleRate` | number | `44100` | Sample rate in Hz |
| `fftSize` | number | `2048` | FFT size (must be power of 2) |
| `trebleBoost` | number | `1` | Treble boost multiplier (0.0-1.0+) |
| `bassBoost` | number | `1` | Bass boost multiplier (0.0-1.0+) |
| `midBoost` | number | `1` | Mid boost multiplier (0.0-1.0+) |

#### Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `extractSonicFingerprint(audioUrl: string)` | `Promise<AudioProfile>` | Downloads and analyzes audio file; returns bass/mid/treble dominance, average_amplitude, RMS energy, dynamic range, optional advanced metrics, and analysis_metadata |
| `analyzeTimeline(audioUrl: string, strategy: SamplingStrategy)` | `Promise<AudioTimelineEvent[]>` | Performs full-song analysis, returning an array of frequency and amplitude data points over time |

### MusicClassifier

*Location:* *[src/core/analysis/MusicClassifier.ts](../src/core/analysis/MusicClassifier.ts)*

*Also known as: ML audio classifier, music analyzer*

Deep semantic analysis of music including genre, mood, and vibe metrics using multiple `essentia.js` and TensorFlow.js models. Supports both single-step (one model) and two-step (embedding + classifier) architectures.

**Usage examples:** [USAGE_IN_OTHER_PROJECTS.md](USAGE_IN_OTHER_PROJECTS.md#musicclassifier)

#### Constructor Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `preset` | `ClassifierPreset` | — | Model preset names; resolved to full configs internally. Can be combined with `models` — explicit entries take precedence |
| `models` | `ModelsConfig` | `DEFAULT_ARWEAVE_MODELS` | Model URLs for each analysis type |
| `topN` | number | `5` | Return top N matches for genres and moods |
| `threshold` | number | `0.05` | Minimum confidence score (5%) |
| `cacheEmbeddings` | boolean | `true` | Cache embedding models for reuse across classifiers |
| `analysisDurationSeconds` | number | — | Analyze only a segment of the song (e.g., 30 seconds). Full song when not set |
| `analysisStartPosition` | number | `0.5` | Position within song to start analysis (0.0–1.0). Only applies when `analysisDurationSeconds` is set |

For complete type definitions (`ModelConfig`, `SingleStepModelConfig`, `TwoStepModelConfig`, `ModelArchitecture`, `GenreListType`, `GenrePreset`, `MoodPreset`, `DanceabilityPreset`, `ClassifierPreset`), see [src/core/analysis/MusicClassifier.ts:15-122](../src/core/analysis/MusicClassifier.ts#L15-L122).

#### DEFAULT_ARWEAVE_MODELS

Pre-configured Arweave-hosted models for zero-setup usage (see [source](../src/core/analysis/MusicClassifier.ts#L379-L395)):

| Model | Architecture | Genre/Mood Type |
|-------|--------------|-----------------|
| `genre` | Two-step (effnet + discogs400) | 400+ subgenres |
| `mood` | Two-step (effnet) | 60+ mood themes |
| `danceability` | Single-step (musicnn) | Binary |

#### Model Presets

Instead of providing raw model URLs, use preset names to select pre-configured models. Presets are resolved to full `ModelConfig` objects in the constructor. Explicit `models` entries override presets for the same category.

**Genre presets:**

| Preset | Architecture | Genre Taxonomy |
|--------|--------------|----------------|
| `discogs400` | Two-step (effnet + discogs400) | Discogs 400+ |
| `jamendo` | Two-step (effnet + jamendo) | MTG Jamendo 87 |
| `tzanetakis` | Single-step (musicnn) | GTZAN 10 |
| `musicnn` | Single-step (musicnn) | MagnaTagATune 50 |

**Mood presets:**

| Preset | Architecture |
|--------|--------------|
| `jamendo` | Two-step (effnet + jamendo) |
| `happyMusicnn` | Single-step (musicnn) |

**Danceability presets:**

| Preset | Architecture |
|--------|--------------|
| `default` | Single-step (musicnn) |

#### Architecture & Mel Bands

Different architectures require different mel-band configurations (see [`ModelArchitecture`](../src/core/analysis/MusicClassifier.ts#L15-L24)):

| Architecture | Mel Bands | Use Case |
|--------------|-----------|----------|
| `musicnn` | 96 | MusiCNN, MSD classifiers |
| `effnet` | 128 | Discogs-EffNet embeddings |
| `vggish` | 64 | VGGish, AudioSet classifiers |
| `tempocnn` | 40 | TempoCNN tempo models |

#### Genre Label Detection

Genre models auto-detect their taxonomy from URL keywords (see [`GenreListType`](../src/core/analysis/MusicClassifier.ts#L26-L35)):

| URL Keyword | Genre List | Count |
|-------------|------------|-------|
| `jamendo` | MTG Jamendo | 87 |
| `discogs400` or `discogs` | Discogs 400 | 400+ |
| `tzanetakis` | GTZAN | 10 |
| `mtt_musicnn` | MagnaTagATune | 50 |

#### Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `analyze(audioUrl)` | `Promise<MusicClassificationProfile>` | Downloads and analyzes audio; returns genres, moods, vibe metrics, and metadata. Supports partial analysis via `analysisDurationSeconds` / `analysisStartPosition` options |
| `clearEmbeddingCache()` | `void` | Clears cached embedding models |
| `clearClassifierCache()` | `void` | Clears cached classifier models |
| `clearAllCaches()` | `void` | Clears all model caches |

#### Exports

| Export | Description |
|--------|-------------|
| `MusicClassifier` | Main classifier class |
| `DEFAULT_ARWEAVE_MODELS` | Pre-configured Arweave model URLs |
| `GENRE_PRESETS` | Registry of genre model presets |
| `MOOD_PRESETS` | Registry of mood model presets |
| `DANCEABILITY_PRESETS` | Registry of danceability model presets |
| `AVAILABLE_PRESETS` | All available preset names by category |
| `GenrePreset` | Type: `'discogs400' \| 'jamendo' \| 'tzanetakis' \| 'musicnn'` |
| `MoodPreset` | Type: `'jamendo' \| 'happyMusicnn'` |
| `DanceabilityPreset` | Type: `'default'` |
| `ClassifierPreset` | Combined preset config: `{ genre?, mood?, danceability? }` |
| `ModelArchitecture` | Type: `'musicnn' \| 'effnet' \| 'vggish' \| 'tempocnn'` |
| `GenreListType` | Type: `'jamendo' \| 'discogs400' \| 'tzanetakis' \| 'mtt_musicnn'` |
| `detectModelArchitecture()` | Detects architecture from URL |
| `detectGenreListType()` | Detects genre list from URL |
| `isTwoStepModel()` | Type guard for two-step config |
| `isSingleStepModel()` | Type guard for single-step config |

### Arweave Gateway Resolution

The engine includes a built-in Arweave gateway manager (`arweaveGatewayManager`) that provides automatic gateway fallback when Arweave URLs fail. `MusicClassifier`, `EssentiaPitchDetector`, `ColorExtractor`, and `PlaylistParser` all use this internally — no configuration needed.

| Export | Description |
|--------|-------------|
| `arweaveGatewayManager` | Singleton instance for resolving Arweave URLs with gateway fallback |
| `ArweaveGatewayManager` | Class: create custom instances with custom gateway lists |
| `isArweaveUrl` | Utility: check if a URL is an Arweave transaction |
| `fetchArweaveVerified` | Method on `ArweaveGatewayManager`: corruption-aware fetch with AO extra-data detection and /raw/ recovery |
| `isMultipartEnvelope` | Utility: detect the AO multipart upload envelope in a response head |
| `getExtraDataCandidates` | Utility: build the max-2-host /raw/-first recovery chain for a failed URL |
| `markExtraData`, `getFreshExtraData`, `clearExtraData`, `clearAllExtraDataVerdicts` | Sticky verdict store (session memory): skip re-diagnosis for known-wrapped txs, with 24h TTL forgiveness |

**Gateway resolution strategy:** Sequential fallback — the original URL's host first, then the persisted gateway from localStorage, then arweave.net, then the remaining static gateways raced in parallel, then AR.IO Wayfinder (wider pool via `FastestPingRoutingStrategy` + `RandomRoutingStrategy` fallback). Each gateway is verified with a real fetch before being used. Dead persisted gateways are cleared automatically.

**Wayfinder configuration:** Uses `NetworkGatewaysProvider` (top 50 gateways by `weights.compositeWeight` — AR.IO's protocol-level composite of performance, tenure, stake, and observer behavior) as the primary candidate pool with `FastestPingRoutingStrategy` (3s timeout). Falls back to a wider pool of 100 gateways via `RandomRoutingStrategy`. Requires both `@ar.io/wayfinder-core` and `@ar.io/sdk`. See [GATEWAY_RESOLUTION.md](features/core/GATEWAY_RESOLUTION.md#tuning-the-gateway-pool) for the full list of `sortBy` options and routing strategy alternatives.

**Solana RPC dependency:** The ar.io SDK reads the gateway registry from Solana, so Wayfinder needs a Solana RPC URL. The default is `https://solana-rpc.publicnode.com` — public, CORS-enabled, no signup required, but rate-limited. For production use, override via the `solanaRpcUrl` config option with a dedicated RPC (Helius, QuickNode, Triton, Alchemy, etc.). **Do not use `https://api.mainnet-beta.solana.com`** — Solana Labs blocks browser-origin requests with HTTP 403, which breaks Wayfinder entirely.

**Default gateways:** arweave.net, then turbo-gateway.com + ardrive.net raced in parallel as fallbacks, then AR.IO Wayfinder.

#### Key Public Methods

| Method | Description |
|--------|-------------|
| `resolveUrl(url, signal?)` | Resolve an Arweave URL to a working gateway URL. Supports `AbortSignal` for cancellation. |
| `fetchArweaveVerified(url, options)` | Corruption-aware fetch for arweave.net's AO multipart-envelope bug. Fetches real bytes, runs the caller's `validate`, and only on failure sniffs for the envelope — then recovers via `/raw/` (same host first, then arweave.net / a mirror, max 2 hosts), records an `AoExtraDataFinding`, and emits `gateway.ao-extra-data`. Sticky session verdicts make later fetches go straight to raw until the 24h TTL expires. See [GATEWAY_RESOLUTION.md — AO extra-data verified fetch](features/core/GATEWAY_RESOLUTION.md#ao-extra-data-verified-fetch). |
| `getExtraDataFindings()` | AO extra-data detection records, newest first (bounded 50). Also on `getDiagnostics().extraDataFindings`. |
| `reportGatewayFailure(url, options?)` | Report a failed fetch. Options: `{ signal?, reason?: 'load-error' \| 'user-cancel-slow' \| 'user-cancel-fast', excludeHost? }`. Fast user cancels preserve the active gateway. `excludeHost` skips a specific gateway during retry. |
| `reportFetchSuccess(timingMs)` | Feed timing data back to the manager. Resets the slow-response counter on fast fetches; increments it on slow ones. Triggers proactive rotation after `maxSlowResponses` consecutive slow fetches. |
| `reportFetchTiming(host, timingMs, success)` | Record real data-transfer timing for a gateway (separate from HEAD-based health checks). |

#### Configuration

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `gateways` | `GatewayConfig[]` | 4 defaults | Gateway list |
| `timeout` | `number` | `5000` | Per-gateway HEAD check timeout (ms) |
| `cacheTTL` | `number` | `86400000` | Per-txId cache TTL (ms, default 24 hours) |
| `slowResponseThreshold` | `number` | `8000` | Threshold above which a fetch is "slow" (ms) |
| `maxSlowResponses` | `number` | `3` | Consecutive slow responses before proactive gateway rotation |
| `solanaRpcUrl` | `string` | `https://solana-rpc.publicnode.com` | Solana RPC URL for the ar.io SDK gateway registry. Override with a dedicated RPC (Helius, QuickNode, etc.) for production. |
| `wayfinderSortBy` | `WayfinderSortBy` | `weights.compositeWeight` | How AR.IO ranks gateways before building the Wayfinder pool. See [Tuning the Gateway Pool](features/core/GATEWAY_RESOLUTION.md#tuning-the-gateway-pool). |
| `wayfinderPrimaryLimit` | `number` | `50` | Primary (FastestPing) Wayfinder pool size. |
| `wayfinderFallbackLimit` | `number` | `100` | Fallback (Random) Wayfinder pool size. |
| `wayfinderStrategy` | `WayfinderStrategy` | `composite-ping-random` | Wayfinder routing strategy preset. See [Wayfinder Strategy Presets](features/core/GATEWAY_RESOLUTION.md#wayfinder-strategy-presets). |

**Persisted gateway:** The active gateway is saved to `localStorage` with a 2-hour TTL. Expired persisted gateways are ignored on the next session, forcing fresh discovery.

**Health-aware filtering:** Gateways with >70% failure rate (and at least 3 checks) are skipped during resolution, unless all gateways would be filtered out.

All model loading includes exponential backoff retries (1s, 2s, 4s) on transient failures, combined with automatic gateway resolution. Non-Arweave URLs pass through unchanged.

### PitchAnalyzer

*Location:* *[src/core/analysis/PitchAnalyzer.ts](../src/core/analysis/PitchAnalyzer.ts)*

*Also known as: pitch analysis, standalone pitch detection, full-track pitch*

Full-track pitch detection that operates on raw audio with zero dependency on beat detection or rhythm generation. Returns per-frame pitch results, melody contour analysis, and summary statistics.

**For comprehensive documentation including usage examples, see [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md#pitch-analysis)**

#### Constructor Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `algorithm` | `PitchAlgorithm` | `'pitch_melodia'` | Pitch detection algorithm |
| `minFrequency` | `number` | `80` | Min frequency in Hz |
| `maxFrequency` | `number` | algorithm-dependent | Max frequency in Hz (1000 for pyin_legacy, 20000 for others) |
| `sampleRate` | `number` | `44100` | Target sample rate |
| `hopSize` | `number` | `1024` | Hop size in samples (~23ms at 44.1kHz, ~43 frames/sec). Larger = faster but lower time resolution |
| `crepeModelUrl` | `string` | — | CREPE model URL |
| `resolveUrl` | `(url) => Promise<string>` | — | URL resolver for Arweave URLs |
| `includeContour` | `boolean` | `true` | Include melody contour analysis |
| `onProgress` | `(phase, progress) => void` | — | Progress callback |

#### Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `analyze(audioUrl)` | `Promise<PitchAnalysisProfile>` | Full-track pitch analysis with optional contour |

#### Distinction from PitchBeatLinker

| Component | Purpose | Beat Dependency |
|-----------|---------|-----------------|
| `PitchAnalyzer` | Standalone pitch analysis for general use | None — works on raw audio |
| `PitchBeatLinker` + `MelodyContourAnalyzer` | Beat-aligned pitch for rhythm game chart generation | Requires beat map |

Use `PitchAnalyzer` when you need pitch analysis without rhythm generation. Use `PitchBeatLinker` when building rhythm game charts.

### ColorExtractor

*Also known as: Color palette extractor, dominant colors, k-means color analyzer*

*Location:* *[src/core/analysis/ColorExtractor.ts](../src/core/analysis/ColorExtractor.ts)*

Extracts dominant colors from image URLs using K-Means clustering (k=4) with Median Cut fallback.

| Method | Returns | Description |
|--------|---------|-------------|
| `extractPalette(imageUrl: string)` | `Promise<ColorPalette>` | Extracts 4 dominant colors ranked by frequency; calculates brightness, saturation, monochrome status |

### SpectrumScanner

*Also known as: Frequency band separator, FFT band analyzer*

*Location:* *[src/core/analysis/SpectrumScanner.ts](../src/core/analysis/SpectrumScanner.ts)*

Separates raw frequency data into bands using rebalanced v2 ranges (prevents treble dominance).

| Method | Returns | Description |
|--------|---------|-------------|
| `separateFrequencyBands(frequencyData, sampleRate)` | `FrequencyBands` | Separates FFT data into bass (20-400Hz), mid (400Hz-4kHz), treble (4kHz-14kHz) bands |
| `calculateDominance(band, bandWidthHz?)` | `number` | Calculates normalized average amplitude for a frequency band (bandwidth-aware) |

---

### CharacterGenerator

*Location:* *[src/core/generation/CharacterGenerator.ts](../src/core/generation/CharacterGenerator.ts)*

*Also known as: Character builder, hero generator, PC creator, D&D character generator*

Creates deterministic D&D 5e character sheets from a seed and audio profile.

#### Class: `CharacterGenerator`

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static generate(seed, audioProfile, track, options?)` | `CharacterSheet` | Generates a complete character sheet deterministically |

**Options:**

| Property | Type | Description |
|----------|------|-------------|
| `level` | `number` | Starting level (1-20). Default: `1` |
| `forceClass` | `Class` | Override the suggested class from audio analysis |
| `forceRace` | `Race` | Override race selection (required when specifying subrace) |
| `subrace` | `string \| 'pure'` | Subrace selection |
| `gameMode` | `'standard' \| 'uncapped'` | Game mode for stat progression. Default: `'standard'` |
| `forceName` | `string` | Override automatic name generation with custom name |
| `deterministicName` | `boolean` | Generate deterministic names (same seed = same name). Default: `true` |
| `extensions` | `CharacterGeneratorExtensions` | Custom extensions for procedural generation |

**Subrace Options:**

| Value | Description | Requirements |
|-------|-------------|--------------|
| `undefined` | Randomly select between 'pure' and available subraces | None |
| `'pure'` | Explicitly no subrace | None |
| `'High Elf'`, etc. | Specific subrace | `forceRace` must be specified |

**Returns:** A complete `CharacterSheet` with race, class, level, ability scores, skills, spells (if applicable), equipment, and appearance.

**Types:**

| Type | Source | Description |
|------|--------|-------------|
| `CharacterSheet` | *[src/core/types/Character.ts](../src/core/types/Character.ts)* | Complete character data structure |
| `CharacterGeneratorOptions` | *[src/core/generation/CharacterGenerator.ts](../src/core/generation/CharacterGenerator.ts)* | Generation options interface |
| `CharacterGeneratorExtensions` | *[src/core/generation/CharacterGenerator.ts](../src/core/generation/CharacterGenerator.ts)* | Custom content extensions |

#### Helper: `RaceSelector`

*Location:* *[src/core/generation/RaceSelector.ts](../src/core/generation/RaceSelector.ts)*

*Also known as: Race picker, ancestry selector*

Deterministically selects a race based on the seed.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static select(rng: SeededRNG)` | `Race` | Selects from: Dwarf, Elf, Halfling, Human, Dragonborn, Gnome, Half-Elf, Half-Orc, Tiefling |

#### Helper: `ClassSuggester`

*Location:* *[src/core/generation/ClassSuggester.ts](../src/core/generation/ClassSuggester.ts)*

*Also known as: Class recommender, job suggester*

Suggests a class based on audio frequency dominance.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static suggest(audioProfile, rng)` | `Class` | **High Bass:** Barbarian, Fighter, Paladin. **High Treble:** Rogue, Ranger, Monk. **High Mid:** Wizard, Cleric, Druid. **High Amplitude:** Bard, Sorcerer, Warlock |

#### Helper: `AbilityScoreCalculator`

*Location:* *[src/core/generation/AbilityScoreCalculator.ts](../src/core/generation/AbilityScoreCalculator.ts)*

*Also known as: Stat calculator, ability mapper*

Maps audio profile to ability scores (STR, DEX, CON, INT, WIS, CHA) using a randomized, 50/50 system.

**System (v2):**
- Each frequency band (bass/mid/treble) is randomly assigned to 2 abilities
- 50% random + 50% audio-influenced for each score
- One of each pair gets "spice" (combined with additional audio metrics like rms_energy, spectral_centroid)
- Result: 8-15 base range (D&D 5e standard array range)

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static calculateBaseScores(audioProfile, rng)` | `AbilityScores` | Randomly assigns bass/mid/treble to ability pairs; calculates 50% random + 50% audio (8-15 range) |
| `static applyRacialBonuses(baseScores, race)` | `AbilityScores` | Adds +2 bonuses based on race (capped at 20) |
| `static calculateModifiers(scores)` | `AbilityScores` | Calculates D&D 5e modifiers (e.g., 15 → +2) |

#### Helper: `SkillAssigner`

*Location:* *[src/core/generation/SkillAssigner.ts](../src/core/generation/SkillAssigner.ts)*

*Also known as: Proficiency assigner, skill selector*

Assigns skill proficiencies based on class.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static assignSkills(characterClass, rng, character?)` | `Record<string, ProficiencyLevel>` | Selects skills from class's available list using weighted selection (if registered via `skillLists` in ExtensionManager) or equal weights. Handles "Expertise" for Bards and Rogues. Supports custom skills via SkillQuery. Optional `character` enables prerequisite validation |

#### Helper: `SpellManager`

*Location:* *[src/core/generation/SpellManager.ts](../src/core/generation/SpellManager.ts)*

*Also known as: Spell manager, magic system, spell slot manager*

Manages spells for spellcasting classes.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static isSpellcaster(characterClass)` | `boolean` | Returns true if the class can cast spells |
| `static getSpellSlots(characterClass, characterLevel)` | `Record<number, { total, used }>` | Gets spell slot counts for a class at a given level |
| `static getCantrips(characterClass)` | `string[]` | Returns all available cantrips for a spellcasting class |
| `static getKnownSpells(characterClass, characterLevel, character?)` | `string[]` | Returns all spells known by a spellcaster at a given level. If `character` provided, filters by prerequisites |
| `static initializeSpells(characterClass, characterLevel, character?)` | `SpellSlots` | Returns complete spell configuration with slots, known spells, and cantrips |
| `static filterCharacterSpells(character)` | `CharacterSheet` | Filters known spells and cantrips by prerequisites, returns updated character sheet |
| `static getSpellCountAtLevel(spellLevel, spellSlots)` | `number` | Returns number of spell slots at a given level |
| `static useSpellSlot(spellSlots, spellLevel)` | `Record<number, { total, used }>` | Consumes one spell slot at the specified level |
| `static restoreSpellSlots(spellSlots, spellLevel?)` | `Record<number, { total, used }>` | Restores spell slots at a specific level or all levels |

#### Helper: `EquipmentGenerator`

*Location:* *[src/core/generation/EquipmentGenerator.ts](../src/core/generation/EquipmentGenerator.ts)*

*Also known as: Inventory manager, gear generator*

Manages inventory and starting gear. For equipment properties, enchanting, and custom equipment, see [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md).

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static getStartingEquipment(characterClass)` | `{ weapons, armor, items }` | Returns starting equipment list for a class |
| `static initializeEquipment(characterClass)` | `CharacterEquipment` | Creates complete equipment state with starting gear equipped |
| `static addItem(equipment, itemName, quantity)` | `CharacterEquipment` | Adds an item to inventory and recalculates weight |
| `static removeItem(equipment, itemName, quantity)` | `CharacterEquipment` | Removes an item from inventory and recalculates weight |
| `static equipItem(equipment, itemName)` | `CharacterEquipment` | Equips an item from inventory |
| `static unequipItem(equipment, itemName)` | `CharacterEquipment` | Unequips an item from inventory |
| `static getInventoryList(equipment)` | `InventoryItem[]` | Returns flattened list of all inventory items |

#### Helper: `AppearanceGenerator`

*Location:* *[src/core/generation/AppearanceGenerator.ts](../src/core/generation/AppearanceGenerator.ts)*

*Also known as: Visual generator, appearance builder*

Generates visual traits.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static generate(seed, characterClass, audioProfile)` | `CharacterAppearance` | **Deterministic:** Body type, skin tone, hair style/color, eye color. **Dynamic:** Primary color (from album art), Aura color (magical classes) |

#### Helper: `NamingEngine`

*Location:* *[src/core/generation/NamingEngine.ts](../src/core/generation/NamingEngine.ts)*

*Also known as: Name generator, character namer*

**Note:** Internal API - automatically called by `CharacterGenerator.generate()`.

Generates RPG-style character names from track metadata using 7 naming formats with weighted distribution (20-20-10-20-15-10-5). Audio characteristics provide ~50% influence through weighted selection, random choice provides ~50%.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `generateName(seed, track, audioProfile, characterClass, deterministic?)` | `string` | Generates name using weighted formats: Class Title (20%), Adjective Construct (20%), Clan Construct (10%), Descriptive Epithet (20%), Compound Adjective (15%), Artist-Inspired (10%), Mononym Subtitle (5%) |
| `cleanTitle(title)` | `string` | Removes "(Official Video)", "[Remix]", "ft.", track numbers, file extensions |

---

## Beat Detection

Beat detection system based on the Ellis Dynamic Programming algorithm. Provides pre-analysis beat map generation and real-time beat event streaming synchronized with audio playback.

**For comprehensive documentation including usage examples, see [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md)**

### Beat Types

*Location:* *[src/core/types/BeatMap.ts](../src/core/types/BeatMap.ts)*

| Type | Description | Key Properties |
|------|-------------|----------------|
| `Beat` | Single detected beat (measure fields derived from `downbeatConfig`) | `timestamp`, `beatInMeasure`, `isDownbeat`, `measureNumber`, `intensity`, `confidence`, `requiredKey?` |
| `BeatMap` | Complete beat map for a track | `audioId`, `duration`, `beats`, `bpm`, `metadata`, `downbeatConfig?` |
| `TimeSignatureConfig` | Time signature configuration | `beatsPerMeasure` |
| `DownbeatSegment` | Segment with downbeat and time signature | `startBeat`, `downbeatBeatIndex`, `timeSignature` |
| `DownbeatConfig` | Manual downbeat configuration | `segments` |
| `BeatMapMetadata` | Algorithm settings used | `version`, `algorithm`, `minBpm`, `maxBpm`, `sensitivity`, `filter`, `dpAlpha`, `hopSizeMs`, `melBands` |
| `BeatEvent` | Event emitted during playback | `beat`, `currentBpm`, `audioTime`, `timeUntilBeat`, `type` |
| `AudioSyncState` | Synchronization state for debugging | `audioContextTime`, `audioElementTime`, `drift`, `isSynchronized`, `outputLatency` |
| `TempoEstimate` | Tempo detection result | `primaryBpm`, `secondaryBpm`, `primaryWeight`, `secondaryWeight`, `targetIntervalSeconds` |
| `BeatMapGeneratorOptions` | Configuration for generation | `minBpm`, `maxBpm`, `sensitivity`, `filter`, `hopSizeMs`, `hopSizeMode`, `dpAlpha`, `melBands`, `melBandsMode`, `gaussianSmoothMs`, `gaussianSmoothMode`, `tempoCenter`, `tempoWidth` |
| `HopSizeMode` | Hop size mode selection | `'efficient'` \| `'standard'` \| `'hq'` \| `'custom'` |
| `HopSizeConfig` | Hop size mode configuration | `mode`, `customValue?` |
| `MelBandsMode` | Mel bands mode selection | `'standard'` \| `'detailed'` \| `'maximum'` |
| `MelBandsConfig` | Mel bands mode configuration | `mode` |
| `GaussianSmoothMode` | Gaussian smooth mode selection | `'minimal'` \| `'standard'` \| `'smooth'` |
| `GaussianSmoothConfig` | Gaussian smooth mode configuration | `mode` |
| `BeatStreamOptions` | Configuration for streaming | `anticipationTime`, `userOffsetMs`, `compensateOutputLatency`, `timingTolerance`, `difficultyPreset`, `customThresholds`, `useInterpolatedBeats`, `ignoreKeyRequirements` |
| `ButtonPressResult` | Button press accuracy result | `accuracy`, `offset`, `matchedBeat`, `absoluteOffset`, `keyMatch`, `pressedKey?`, `requiredKey?` |
| `AccuracyThresholds` | Accuracy thresholds for difficulty | `perfect`, `great`, `good`, `ok` |
| `DifficultyPreset` | Preset difficulty levels | `'easy'` \| `'medium'` \| `'hard'` \| `'custom'` |
| `ThresholdValidationResult` | Validation result for thresholds | `valid: boolean`, `errors: string[]` |
| `BeatSource` | Source of a beat | `'detected'` \| `'interpolated'` |
| `BeatWithSource` | Beat with source information | `source`, `distanceToAnchor?`, `nearestAnchorTimestamp?` (extends `Beat`) |
| `QuarterNoteDetection` | Quarter note detection result | `intervalSeconds`, `bpm`, `confidence`, `histogramPeak`, `secondaryPeaks`, `method`, `denseSectionCount`, `denseSectionBeats` |
| `GapAnalysis` | Gap analysis between beats | `totalGaps`, `halfNoteGaps`, `anomalies`, `avgGapSize`, `gridAlignmentScore` |
| `InterpolationMetadata` | Metadata about interpolation | `quarterNoteDetection`, `gapAnalysis`, `detectedBeatCount`, `interpolatedBeatCount`, `totalBeatCount`, `interpolationRatio`, `avgInterpolatedConfidence`, `tempoDriftRatio`, `detectedClusterTempos?`, `hasMultipleTempos`, `tempoSections?`, `hasMultiTempoApplied?` |
| `TempoSection` | Tempo section with boundaries | `start`, `end`, `bpm`, `intervalSeconds`, `beatCount`, `startBeatIndex`, `endBeatIndex` |
| `InterpolatedBeatMap` | Beat map with interpolation | `audioId`, `duration`, `detectedBeats`, `mergedBeats`, `quarterNoteInterval`, `quarterNoteBpm`, `quarterNoteConfidence`, `originalMetadata`, `interpolationMetadata` |
| `BeatInterpolationOptions` | Configuration for interpolation | `minAnchorConfidence`, `gridSnapTolerance`, `tempoAdaptationRate`, `extrapolateStart`, `extrapolateEnd`, `anomalyThreshold`, `denseSectionMinBeats`, `gridAlignmentWeight`, `anchorConfidenceWeight`, `paceConfidenceWeight`, `tempoSectionThreshold`, `minClusterBeats`, `enableMultiTempo` |
| `SubdivisionType` | Types of beat subdivision | `'quarter'` \| `'half'` \| `'eighth'` \| `'sixteenth'` \| `'triplet8'` \| `'triplet4'` \| `'dotted4'` \| `'dotted8'` \| `'swing'` \| `'offbeat8'` \| `'rest'` |
| `SubdivisionConfig` | Per-beat subdivision config | `beatSubdivisions: Map<number, SubdivisionType>`, `defaultSubdivision` |
| `UnifiedBeatMap` | Unified beat map (detected + interpolated merged) | `audioId`, `duration`, `beats`, `detectedBeatIndices`, `quarterNoteInterval`, `quarterNoteBpm`, `downbeatConfig`, `tempoSections?`, `originalMetadata` |
| `SubdividedBeat` | Beat in a subdivided map (extends Beat, includes `requiredKey?`) | `beatInMeasure` (decimal), `isDetected`, `originalBeatIndex?`, `subdivisionType`, `requiredKey?` |
| `SubdividedBeatMap` | Beat map after subdivision | `audioId`, `duration`, `beats`, `detectedBeatIndices`, `subdivisionConfig`, `downbeatConfig`, `tempoSections?`, `subdivisionMetadata` |
| `SubdivisionMetadata` | Metadata about subdivision process | `originalBeatCount`, `subdividedBeatCount`, `averageDensityMultiplier`, `explicitBeatCount`, `subdivisionsUsed`, `hasMultipleTempos`, `maxDensity` |
| `BeatSubdividerOptions` | Configuration for BeatSubdivider | `tolerance`, `defaultIntensity`, `defaultConfidence` |
| `SubdivisionPlaybackOptions` | Configuration for real-time subdivision controller | `initialSubdivision`, `transitionMode`, `onSubdivisionChange`, `anticipationTime`, `timingTolerance`, `userOffsetMs`, `compensateOutputLatency` |
| `SubdivisionBeatEvent` | Event emitted during playback | `beat`, `currentSubdivision`, `timeUntilBeat`, `audioTime`, `type` |
| `SubdivisionCallback` | Callback type for beat events | `(event: SubdivisionBeatEvent) => void` |
| `SubdivisionTransitionMode` | Transition mode for subdivision changes | `'immediate'` \| `'next-downbeat'` \| `'next-measure'` |
| `GrooveDirection` | Direction of established pocket relative to beat | `'push'` \| `'pull'` \| `'neutral'` |
| `GrooveTier` | Groove intensity tier based on hotness | `'D'` \| `'C'` \| `'B'` \| `'A'` \| `'S'` \| `'SS'` \| `'Platinum'` |
| `GrooveResult` | Result returned after each hit recorded | `pocketDirection`, `establishedOffset`, `consistency`, `hotness`, `tier`, `streakLength`, `inPocket`, `pocketWindow` |
| `GrooveState` | Snapshot of current groove analyzer state | `pocketDirection`, `establishedOffset`, `hotness`, `tier`, `streakLength`, `hitCount`, `pocketWindow` |
| `GrooveAnalyzerOptions` | Configuration for GrooveAnalyzer | `minHitsForPocket`, `basePocketWindowFraction`, `minPocketWindowSeconds`, `hotnessGainPerHit`, `hotnessLossOnBreak`, `hotnessLossOnMiss`, `averagingWindowSize`, `neutralDeadZone` |
| `GroovePenaltyConfig` | Groove penalty configuration for difficulty presets | `hotnessLossOnMiss`, `hotnessLossOnBreak` |

### BeatMapGenerator

*Location:* *[src/core/analysis/beat/BeatMapGenerator.ts](../src/core/analysis/beat/BeatMapGenerator.ts)*

Generates beat maps from audio using the Ellis DP algorithm. Analyzes entire track to detect beats and apply measure labels from optional `downbeatConfig`.

**Constructor:**

```typescript
constructor(options?: BeatMapGeneratorOptions)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `minBpm` | 60 | Minimum BPM to detect |
| `maxBpm` | 180 | Maximum BPM to detect |
| `sensitivity` | 1.0 | Pre-processing sensitivity (0.1-10.0) |
| `filter` | 0.0 | Post-processing grid-alignment filter (0.0-1.0) |
| `noiseFloorThreshold` | 0 | Minimum threshold to prevent noise detection |
| `hopSizeMs` | 4 | Milliseconds between FFT frames (Ellis 2007 paper spec) |
| `hopSizeMode` | `{ mode: 'standard' }` | Hop size mode (alternative to `hopSizeMs`) |
| `fftSize` | 2048 | FFT window size in samples |
| `rollingBpmWindowSize` | 8 | Number of beats for rolling BPM calculation |
| `dpAlpha` | 680 | Ellis balance factor for tempo consistency |
| `melBands` | 40 | Number of Mel frequency bands for OSE |
| `melBandsMode` | `{ mode: 'standard' }` | Mel bands mode (alternative to `melBands`) |
| `highPassCutoff` | 0.4 | Hz, removes DC offset from OSE |
| `gaussianSmoothMs` | 20 | Gaussian smoothing window for OSE |
| `gaussianSmoothMode` | `{ mode: 'standard' }` | Gaussian smooth mode (alternative to `gaussianSmoothMs`) |
| `tempoCenter` | 0.5 | Seconds, center of tempo perception bias (120 BPM) |
| `tempoWidth` | 1.4 | Octaves, width of tempo perception weighting |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `generateBeatMap(audioUrl, audioId, downbeatConfig?, progressCallback?)` | `Promise<BeatMap>` | Generate beat map from audio URL |
| `generateBeatMapFromBuffer(audioBuffer, audioId, progressCallback?)` | `Promise<BeatMap>` | Generate beat map from AudioBuffer |
| `getProgress()` | `BeatMapGenerationProgress` | Get current generation progress |
| `cancel()` | `void` | Cancel ongoing generation |
| `static toJSON(beatMap)` | `string` | Export beat map as JSON string |
| `static fromJSON(json)` | `BeatMap` | Load beat map from JSON string |
| `static saveToFile(beatMap, path)` | `Promise<void>` | Save beat map to disk (Node.js only) |
| `static loadFromFile(path)` | `Promise<BeatMap>` | Load beat map from disk (Node.js only) |

### BeatStream

*Location:* *[src/core/analysis/beat/BeatStream.ts](../src/core/analysis/beat/BeatStream.ts)*

Real-time beat event streaming synchronized with audio playback. Emits upcoming, exact, and passed beat events.

**Supported Input Types:**
- `BeatMap` - Standard beat map with detected beats
- `InterpolatedBeatMap` - Beat map with interpolated beats (use `useInterpolatedBeats` option)
- `SubdividedBeatMap` - Beat map with subdivision applied (eighth notes, triplets, etc.)

**Constructor:**

```typescript
constructor(beatMap: BeatMap | InterpolatedBeatMap | SubdividedBeatMap, audioContext: AudioContext, options?: BeatStreamOptions)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `anticipationTime` | 2.0 | Time before beat to emit 'upcoming' event (seconds) |
| `userOffsetMs` | 0 | Player-calibrated audio/visual offset |
| `compensateOutputLatency` | true | Auto-adjust using AudioContext.outputLatency |
| `timingTolerance` | 0.01 | Synchronization tolerance (10ms) |
| `difficultyPreset` | `'hard'` | Difficulty preset (`'easy'`, `'medium'`, `'hard'`, `'custom'`). Ignored if `customThresholds` provided. |
| `customThresholds` | `{}` | Custom accuracy thresholds (partial `AccuracyThresholds`). Overrides `difficultyPreset`. |
| `useInterpolatedBeats` | `false` | Use `mergedBeats` from `InterpolatedBeatMap` instead of `beats` |
| `ignoreKeyRequirements` | `false` | Ignore required key assignments on beats (easy mode - timing-only evaluation) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `subscribe(callback)` | `() => void` | Subscribe to beat events, returns unsubscribe function |
| `start()` | `void` | Start streaming beat events |
| `stop()` | `void` | Stop streaming beat events |
| `seek(time)` | `void` | Seek to a specific time in seconds |
| `getUpcomingBeats(count)` | `Beat[]` | Get next N beats for pre-rendering animations |
| `getBeatAtTime(time)` | `Beat \| null` | Get beat at specific time |
| `getSyncState()` | `AudioSyncState` | Get current synchronization state for debugging |
| `getCurrentBpm()` | `number` | Get current BPM calculated from recent beat intervals |
| `checkButtonPress(timestamp, pressedKey?)` | `ButtonPressResult` | Check button press accuracy against nearest beat using configured thresholds. Optional `pressedKey` for key-matching beats. |
| `getLastBeatAccuracy()` | `ButtonPressResult \| null` | Get accuracy of last button press |
| `getAccuracyThresholds()` | `AccuracyThresholds` | Get current accuracy thresholds being used |
| `setDifficulty(options)` | `void` | Change difficulty settings mid-stream for adaptive gameplay |

**Accuracy Levels:** Perfect, Great, Good, Ok, Miss, WrongKey (thresholds vary by difficulty preset; WrongKey is for correct timing but wrong key press)

**Difficulty Presets:**

| Preset | Perfect | Great | Good | Ok |
|--------|---------|-------|------|-----|
| Easy | ±35ms | ±70ms | ±110ms | ±150ms |
| Medium | ±10ms | ±25ms | ±50ms | ±100ms |
| Hard | ±8ms | ±20ms | ±40ms | ±75ms |

### Beat Key Helper Functions

*Location:* *[src/core/analysis/beat/beatKeyHelpers.ts](../src/core/analysis/beat/beatKeyHelpers.ts)*

Utility functions for assigning and managing required keys on beat maps. Used for rhythm game chart creation where specific keys must be pressed for specific beats.

**Types:**

| Type | Description | Key Properties |
|------|-------------|----------------|
| `KeyAssignableBeatMap` | Union type of beat maps supporting key assignment | `BeatMap` \| `InterpolatedBeatMap` \| `UnifiedBeatMap` \| `SubdividedBeatMap` |
| `KeyAssignment` | Assignment for bulk key operations | `beatIndex`, `key` (string or null to remove) |

**Functions:**

| Function | Returns | Description |
|----------|---------|-------------|
| `assignKeyToBeat<T>(beatMap, beatIndex, key)` | `T` | Assign a required key to a single beat (immutable). Pass `null` to remove. |
| `assignKeysToBeats<T>(beatMap, assignments)` | `T` | Bulk assign keys to multiple beats in one operation |
| `extractKeyMap(beatMap)` | `Map<number, string>` | Extract map of beatIndex → requiredKey for beats with keys |
| `clearAllKeys<T>(beatMap)` | `T` | Remove all required key assignments from a beat map |
| `hasRequiredKeys(beatMap)` | `boolean` | Check if any beats have required keys assigned |
| `getKeyCount(beatMap)` | `number` | Count beats with required keys |
| `getUsedKeys(beatMap)` | `string[]` | Get unique keys used (sorted alphabetically) |

**Key Matching Behavior:**

The engine performs simple string comparison for key matching. The frontend is responsible for mapping physical inputs to logical key strings before calling the engine:

- Keyboard arrow keys → pass `"up"`, `"down"`, `"left"`, `"right"`
- Game controller D-pad → pass `"up"`, `"down"`, `"left"`, `"right"`
- Game controller face buttons → pass `"a"`, `"b"`, `"x"`, `"y"`
- Touch screen zones → pass any custom string

### GrooveAnalyzer

*Location:* *[src/core/analysis/beat/GrooveAnalyzer.ts](../src/core/analysis/beat/GrooveAnalyzer.ts)*

A "groove meter" system that rewards **consistency in timing feel** rather than proximity to perfect center. Inspired by Devil May Cry's style meter - it's not about being mechanically perfect, it's about establishing and maintaining a consistent "pocket."

**Core Philosophy:**
- Hitting consistently 30ms behind the beat = GOOD (you're in a pocket)
- Hitting perfectly on beat after establishing a behind-beat pocket = BAD (you broke the feel)
- The meter charges when you maintain consistency to YOUR established pocket, not to absolute perfection

**Constructor:**

```typescript
constructor(options?: Partial<GrooveAnalyzerOptions>)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `minHitsForPocket` | 3 | Minimum hits to establish a pocket |
| `basePocketWindowFraction` | 0.03125 | Base pocket window as fraction of beat (1/32 note) |
| `minPocketWindowSeconds` | 0.015 | Minimum pocket window (15ms floor for progressive tightening) |
| `hotnessGainPerHit` | 8 | Hotness gain per consistent hit |
| `hotnessLossOnBreak` | 80 | Hotness loss on pocket break |
| `hotnessLossOnMiss` | 80 | Hotness loss on missed beat |
| `averagingWindowSize` | 4 | Number of recent hits to average for pocket establishment |
| `neutralDeadZone` | 0.010 | Dead zone around zero for neutral classification (±10ms = 20ms total) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `recordHit(offset, bpm, currentTime, accuracy)` | `GrooveResult` | Record a button press hit and get groove analysis. Offset is timing offset in seconds (negative = early/push, positive = late/pull). BPM is current tempo for BPM-aware window calculation. currentTime is audio time for groove duration tracking. accuracy from `buttonResult.accuracy` - when `'miss'` or `'wrongKey'`, hotness decreases instead of increases. |
| `recordMiss()` | `GrooveResult` | Record a missed beat (user didn't press). Reduces hotness by configured miss penalty, resets streak, but keeps established pocket. |
| `getState()` | `GrooveState` | Get current groove analyzer state snapshot |
| `reset()` | `void` | Reset the analyzer to initial state |
| `setDifficulty(options)` | `void` | Set difficulty level for groove penalties. Updates `hotnessLossOnMiss` and `hotnessLossOnBreak` based on preset or custom values. |

**Difficulty Presets:**

Groove penalties can be adjusted based on difficulty level. Higher difficulties have more severe penalties for misses and wrong keys.

| Preset | `hotnessLossOnMiss` | `hotnessLossOnBreak` | Description |
|--------|---------------------|----------------------|-------------|
| `easy` | 50 | 50 | Forgiving for casual players |
| `medium` | 80 | 80 | Balanced difficulty |
| `hard` | 120 | 120 | Strict for veterans |
| `custom` | (varies) | (varies) | Use `customPenalties` parameter |

**Related Exports:**

| Export | Description |
|--------|-------------|
| `EASY_GROOVE_PENALTIES` | Easy difficulty penalty config |
| `MEDIUM_GROOVE_PENALTIES` | Medium difficulty penalty config |
| `HARD_GROOVE_PENALTIES` | Hard difficulty penalty config |
| `GROOVE_PENALTY_PRESETS` | Map of preset names to penalty configs |
| `getGroovePenaltiesForPreset(preset, customPenalties?)` | Get penalty config for a preset |

**Pocket Detection:**

The analyzer tracks recent hit offsets in a rolling window (default: 4 hits) and calculates a running average to establish a "pocket center." Direction is determined from the average:
- **push**: Playing ahead of the beat (negative offset, rushing)
- **pull**: Playing behind the beat (positive offset, dragging)
- **neutral**: Playing on the beat (within ±10ms dead zone)

**Tier System:**

Hotness is uncapped and determines your groove tier. Higher tiers have tighter pocket windows:

| Tier | Hotness Range | Window (120 BPM) |
|------|---------------|------------------|
| D | 0-33 | 31ms |
| C | 33-66 | 25ms |
| B | 66-100 | 20ms |
| A | 100-150 | 15ms |
| S | 150-200 | 10ms |
| SS | 200-350 | 7ms |
| Platinum | 350+ | 5ms |

The `tier` field is included in both `GrooveResult` and `GrooveState` for easy UI display.

**Related Tier Exports:**

| Export | Description |
|--------|-------------|
| `GROOVE_TIERS` | Array of tier configurations |
| `getGrooveTier(hotness)` | Get tier for a hotness value |
| `getGrooveWindowMs(hotness)` | Get pocket window in milliseconds |
| `getMinHotnessForTier(tier)` | Get minimum hotness for a tier |

**For detailed formulas (BPM-aware window calculation, consistency quadratic falloff) and examples:** See [features/AUDIO_ANALYSIS.md#groove-meter](features/audio/AUDIO_ANALYSIS.md#groove-meter)

**Design Notes:**

- **Standalone Class**: GrooveAnalyzer is standalone - frontend creates and manages it separately from BeatStream
- **Direction Change = Gradual Shift**: Rolling average naturally drifts to new direction, no hard reset
- **No Serialization**: Ephemeral "fun" metric, no persistence required
- **Frontend Responsibility**: Engine provides hotness, direction, consistency - frontend decides visual representation

### OnsetStrengthEnvelope

*Location:* *[src/core/analysis/beat/OnsetStrengthEnvelope.ts](../src/core/analysis/beat/OnsetStrengthEnvelope.ts)*

Calculates perceptual onset strength envelope using Mel spectrogram as described in Ellis Section 3.1.

**Constructor:**

```typescript
constructor(config?: OSEConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `targetSampleRate` | 8000 | Target sample rate for resampling |
| `fftWindowSize` | 32 | FFT window size in milliseconds |
| `hopSizeMs` | 4 | Hop size in milliseconds (Ellis 2007 paper spec) |
| `hopSizeMode` | `{ mode: 'standard' }` | Hop size mode (alternative to `hopSizeMs`) |
| `melBands` | 40 | Number of Mel frequency bands |
| `melBandsMode` | `{ mode: 'standard' }` | Mel bands mode (alternative to `melBands`) |
| `highPassCutoff` | 0.4 | High-pass filter cutoff in Hz |
| `gaussianSmoothMs` | 20 | Gaussian smoothing window in ms |
| `gaussianSmoothMode` | `{ mode: 'standard' }` | Gaussian smooth mode (alternative to `gaussianSmoothMs`) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `calculate(audioBuffer)` | `OSEResult` | Calculate onset strength envelope from audio buffer |

**OSEResult:**

| Property | Description |
|----------|-------------|
| `envelope` | Float32Array of onset strength values |
| `sampleRate` | Sample rate of the envelope |
| `frameCount` | Number of frames |
| `hopSize` | Hop size in samples |

### BeatTracker

*Location:* *[src/core/analysis/beat/BeatTracker.ts](../src/core/analysis/beat/BeatTracker.ts)*

Dynamic Programming beat tracker implementing the Ellis algorithm. Finds globally optimal beat sequence.

**Constructor:**

```typescript
constructor(config?: BeatTrackerConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `dpAlpha` | 680 | Ellis balance factor |
| `minPredecessorRatio` | 0.5 | Minimum predecessor ratio (τp/2) |
| `maxPredecessorRatio` | 2.0 | Maximum predecessor ratio (2τp) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `trackBeats(onsetEnvelope, tempoEstimate, config?)` | `BeatTrackingResult` | Track beats using DP algorithm |

**BeatTrackingResult:**

| Property | Description |
|----------|-------------|
| `beats` | Array of Beat objects |
| `rawBeatIndices` | Frame indices of detected beats |
| `scores` | Cumulative scores at each beat |

### TempoDetector

*Location:* *[src/core/analysis/beat/TempoDetector.ts](../src/core/analysis/beat/TempoDetector.ts)*

Estimates global tempo using autocorrelation with perceptual weighting (Ellis Section 3.2).

**Constructor:**

```typescript
constructor(config?: TempoDetectorConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `tempoCenter` | 0.5 | Tempo center in seconds (120 BPM) |
| `tempoWidth` | 1.4 | Tempo width in octaves |
| `minBpm` | 60 | Minimum BPM |
| `maxBpm` | 180 | Maximum BPM |
| `useOctaveResolution` | `false` | Enable TPS2 octave resolution to fix half-tempo/double-tempo ambiguity. When enabled, uses Ellis 2007 duple meter calculation to prefer tempos with strong half-period evidence. Enable this if tempo detection is returning half the actual BPM (e.g., 73 BPM instead of 146 BPM). |
| `useTripleMeter` | `false` | Enable TPS3 triple meter resolution for 3/4 and 6/8 time signatures. Uses Ellis 2007 triple meter calculation (TPS3) to boost tempos with strong third-period evidence. Enable for waltzes, 6/8 shuffles, and other triple-meter music where beats occur in groups of three. Works independently of `useOctaveResolution` and can be enabled simultaneously. |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `estimateTempo(onsetEnvelope, hopSize)` | `TempoEstimate` | Estimate tempo from onset envelope |

### reapplyDownbeatConfig

*Location:* *[src/core/types/BeatMap.ts](../src/core/types/BeatMap.ts)*

Standalone function that recalculates measure labels based on a new `DownbeatConfig`. This is the primary way to set downbeat configuration - the typical workflow is to generate the beat map first with default config, examine it to identify the correct downbeat position, then call this function to apply the correct configuration.

**Note:** This does NOT re-analyze audio - it only recalculates measure labels.

**Signature:**

```typescript
function reapplyDownbeatConfig(beatMap: BeatMap, newConfig: DownbeatConfig): BeatMap
```

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `beatMap` | `BeatMap` | The original beat map |
| `newConfig` | `DownbeatConfig` | New downbeat configuration to apply |

**Returns:** New `BeatMap` with updated measure labels (original is not modified)

**Throws:** Error if configuration is invalid or `downbeatBeatIndex` exceeds total beats

**For usage examples:** See [features/AUDIO_ANALYSIS.md#downbeat-configuration](features/audio/AUDIO_ANALYSIS.md#downbeat-configuration)

### BeatInterpolator

*Location:* *[src/core/analysis/beat/BeatInterpolator.ts](../src/core/analysis/beat/BeatInterpolator.ts)*

Post-processing pass that fills gaps in beat maps with interpolated beats. Uses the **Pace + Anchors model** with **dense section priority** to determine the quarter note interval, then generates a complete beat grid.

**Key Concepts:**

- **Pace**: The quarter note interval established from dense sections (sections with consistent beat detection)
- **Anchors**: Individual detected beats that validate the grid and override interpolated beats
- **Dense Section Priority**: Intervals from sections with consistent beat detection are weighted higher than sparse sections
- **Two Output Streams**: `detectedBeats` (original) and `mergedBeats` (interpolated + detected override)

**Constructor:**

```typescript
constructor(options?: BeatInterpolationOptions)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `minAnchorConfidence` | 0.3 | Minimum confidence for a beat to be used as an anchor |
| `gridSnapTolerance` | 0.05 | Tolerance in seconds for snapping detected beats to grid |
| `tempoAdaptationRate` | 0.3 | Rate of tempo adaptation at anchor points (0=fixed, 1=full) |
| `extrapolateStart` | true | Whether to extrapolate grid before first detected beat |
| `extrapolateEnd` | true | Whether to extrapolate grid after last detected beat |
| `anomalyThreshold` | 0.4 | Multiplier for anomaly detection (0.4 = 40% deviation) |
| `denseSectionMinBeats` | 3 | Minimum beats to count as a dense section |
| `gridAlignmentWeight` | 0.5 | Weight for grid alignment in confidence calculation |
| `anchorConfidenceWeight` | 0.3 | Weight for anchor confidence in confidence calculation |
| `paceConfidenceWeight` | 0.2 | Weight for pace confidence in confidence calculation |
| `tempoSectionThreshold` | 0.1 | Tempo difference threshold for section detection (10%) |
| `minClusterBeats` | 4 | Minimum beats for a valid tempo cluster |
| `enableMultiTempo` | false | Enable multi-tempo analysis for tracks with tempo changes |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `interpolate(beatMap)` | `InterpolatedBeatMap` | Interpolate beats in a beat map |
| `getConfig()` | `Required<BeatInterpolationOptions>` | Get current configuration |
| `static toJSON(interpolatedBeatMap)` | `string` | Export interpolated beat map as JSON string |
| `static fromJSON(jsonString)` | `InterpolatedBeatMap` | Load interpolated beat map from JSON string |
| `static saveToFile(interpolatedBeatMap, filePath)` | `Promise<void>` | Save to disk (Node.js only) |
| `static loadFromFile(filePath)` | `Promise<InterpolatedBeatMap>` | Load from disk (Node.js only) |

**For usage examples:** See [features/AUDIO_ANALYSIS.md#beat-interpolation](features/audio/AUDIO_ANALYSIS.md#beat-interpolation)

**Confidence Model:**

Interpolated beat confidence is calculated from three components:

| Component | Default Weight | Description |
|-----------|----------------|-------------|
| Grid Alignment | 50% | How well surrounding anchors align to the established pace |
| Anchor Confidence | 30% | Average confidence of detected beats bounding this gap |
| Pace Confidence | 20% | Confidence in the quarter note detection itself |

**Constants:**

| Constant | Value | Description |
|----------|-------|-------------|
| `DEFAULT_BEAT_INTERPOLATION_OPTIONS` | See above | Default interpolation options |

### BeatSubdivider

*Location:* *[src/core/analysis/beat/BeatSubdivider.ts](../src/core/analysis/beat/BeatSubdivider.ts)*

Transforms a UnifiedBeatMap into a SubdividedBeatMap by applying rhythmic subdivision patterns. Supports half notes, eighth notes, sixteenth notes, triplets, and dotted patterns. Each beat can have its own subdivision type for fine-grained control.

**Key Concepts:**

- **Processing Pipeline**: `BeatMap` → `InterpolatedBeatMap` → `UnifiedBeatMap` → `SubdividedBeatMap`
- **Subdivision Types**: Quarter (1x), Half (0.5x), Eighth (2x), Sixteenth (4x - maximum), Triplets, Dotted patterns
- **Per-Beat Control**: Each beat can have its own subdivision type via `beatSubdivisions` map
- **Tempo-Aware**: Uses TempoSection intervals for multi-tempo tracks

**Constructor:**

```typescript
constructor(options?: BeatSubdividerOptions)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `tolerance` | 0.02 (20ms) | Tolerance for aligning beats to detected beats |
| `defaultIntensity` | 0.5 | Default intensity for newly generated beats (0.0 - 1.0) |
| `defaultConfidence` | 0.7 | Default confidence for newly generated beats (0.0 - 1.0) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `subdivide(unifiedMap, config?)` | `SubdividedBeatMap` | Subdivide a unified beat map according to per-beat configuration |

**Subdivision Types:**

| Type | Density | Description | Beat Labels in 4/4 |
|------|---------|-------------|---------------------|
| `'quarter'` | 1x | No change (standard) | 0, 1, 2, 3 |
| `'half'` | 0.5x | Beats on 1 and 3 only | 0, 2, 4, 6 |
| `'eighth'` | 2x | Double density | 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5 |
| `'sixteenth'` | 4x | Maximum density | 0, 0.25, 0.5, 0.75, 1, 1.25... |
| `'triplet8'` | 3x | Eighth triplets (3 per quarter) | 0, 0.33, 0.66, 1, 1.33, 1.66... |
| `'triplet4'` | 1.5x | Quarter triplets (3 per 2 beats, 2-beat structure) | 0, 0.66, 1.33, 2, 2.66... |
| `'dotted4'` | 0.67x | Dotted quarter (2-beat structure with interp at 0.5) | 0, 0.5, 2, 2.5, 4, 4.5... |
| `'dotted8'` | 2x | Dotted eighth (3/4 + 1/4 pattern) | 0, 0.75, 1, 1.75, 2... |
| `'swing'` | 2x | Swing feel (2/3 + 1/3 pattern) | 0, 0.667, 1, 1.667, 2... |
| `'offbeat8'` | 1x | Offbeat eighth (8th rest + 8th note) | 0.5, 1.5, 2.5, 3.5... |
| `'rest'` | 0x | No beat generated (creates gaps) | (none) |

**2-Beat Structure Types:** `triplet4` and `dotted4` are 2-beat structures that only process beats at even `beatInMeasure` positions (0, 2, 4, 6...). This allows proper triplet and dotted patterns across beat pairs.

**For usage examples:** See [features/AUDIO_ANALYSIS.md#beat-subdivision](features/audio/AUDIO_ANALYSIS.md#beat-subdivision)

**Per-Beat Configuration:**

The `beatSubdivisions` map allows assigning different subdivisions to specific beat indices. Beats not in the map use `defaultSubdivision`. This enables creating complex rhythmic phrases where each beat can have a different feel.

**Validation Functions:**

| Function | Description |
|----------|-------------|
| `validateSubdivisionConfig(config)` | Structural validation for subdivision config |
| `validateSubdivisionConfigAgainstBeats(config, totalBeats)` | Validate beat indices against beat count |
| `validateSubdivisionDensity(subdivision)` | Ensure density doesn't exceed maximum (4x) |
| `isValidSubdivisionType(value)` | Type guard for SubdivisionType |
| `getSubdivisionDensity(subdivision)` | Get density multiplier for a subdivision type |

**Constants:**

| Constant | Value | Description |
|----------|-------|-------------|
| `DEFAULT_SUBDIVISION_CONFIG` | `{ beatSubdivisions: new Map(), defaultSubdivision: 'quarter' }` | Default subdivision config |
| `MAX_SUBDIVISION_DENSITY` | 4 | Maximum density (sixteenth notes) |
| `VALID_SUBDIVISION_TYPES` | Array of all valid types | For validation |

### unifyBeatMap

*Location:* *[src/core/analysis/beat/utils/unifyBeatMap.ts](../src/core/analysis/beat/utils/unifyBeatMap.ts)*

Standalone function that converts an InterpolatedBeatMap into a UnifiedBeatMap. This flattens detected + interpolated beats into a single unified list, preparing the beat map for subdivision.

**Signature:**

```typescript
function unifyBeatMap(interpolatedBeatMap: InterpolatedBeatMap): UnifiedBeatMap
```

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `interpolatedBeatMap` | `InterpolatedBeatMap` | The interpolated beat map to unify |

**Returns:** `UnifiedBeatMap` ready for subdivision

**For usage examples:** See [features/AUDIO_ANALYSIS.md#beat-subdivision](features/audio/AUDIO_ANALYSIS.md#beat-subdivision)

### subdivideBeatMap

*Location:* *[src/core/analysis/beat/utils/subdivideBeatMap.ts](../src/core/analysis/beat/utils/subdivideBeatMap.ts)*

Convenience function that combines unification and subdivision into a single step. Takes an InterpolatedBeatMap and SubdivisionConfig, returns a SubdividedBeatMap.

**Signature:**

```typescript
function subdivideBeatMap(
    interpolatedBeatMap: InterpolatedBeatMap,
    config?: SubdivisionConfig,
    options?: BeatSubdividerOptions
): SubdividedBeatMap
```

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `interpolatedBeatMap` | `InterpolatedBeatMap` | The interpolated beat map to subdivide |
| `config` | `SubdivisionConfig?` | Optional subdivision configuration (defaults to quarter notes) |
| `options` | `BeatSubdividerOptions?` | Optional BeatSubdivider options |

**Returns:** `SubdividedBeatMap` with subdivision applied

**For usage examples:** See [features/AUDIO_ANALYSIS.md#beat-subdivision](features/audio/AUDIO_ANALYSIS.md#beat-subdivision)

### SubdivisionPlaybackController

*Location:* *[src/core/playback/SubdivisionPlaybackController.ts](../src/core/playback/SubdivisionPlaybackController.ts)*

Real-time subdivision controller for practice mode. Enables instant switching between subdivision types during playback, allowing users to practice with different rhythmic densities (e.g., start with quarter notes, then switch to eighth notes).

**Key Concepts:**

- **Real-Time Generation**: Beats are generated on-the-fly based on current subdivision type
- **Instant Switching**: Change subdivision type at any time during playback
- **Transition Modes**: Configurable behavior for when subdivision changes take effect
- **Web Audio Integration**: Precise timing using AudioContext for synchronization

**Constructor:**

```typescript
constructor(
    unifiedMap: UnifiedBeatMap,
    audioContext: AudioContext,
    options?: SubdivisionPlaybackOptions
)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `initialSubdivision` | `'quarter'` | Starting subdivision type |
| `transitionMode` | `'immediate'` | How to handle subdivision changes (`'immediate'`, `'next-downbeat'`, `'next-measure'`) |
| `onSubdivisionChange` | `undefined` | Callback when subdivision changes `(oldType, newType) => void` |
| `anticipationTime` | `2.0` | Time before beat to emit 'upcoming' event (seconds) |
| `timingTolerance` | `0.01` | Tolerance for beat event detection (10ms) |
| `userOffsetMs` | `0` | User-calibrated audio/visual offset (milliseconds) |
| `compensateOutputLatency` | `true` | Auto-adjust using AudioContext.outputLatency |

**Properties:**

| Property | Type | Description |
|----------|------|-------------|
| `subdivision` | `SubdivisionType` | Get the current subdivision type (read-only) |
| `beatMap` | `UnifiedBeatMap` | Get the unified beat map (read-only) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `subscribe(callback)` | `() => void` | Subscribe to beat events, returns unsubscribe function |
| `setSubdivision(type)` | `void` | Change subdivision type in real-time |
| `setTransitionMode(mode)` | `void` | Change transition mode during playback |
| `play()` | `void` | Start streaming beat events |
| `stop()` | `void` | Stop streaming and reset state |
| `pause()` | `void` | Pause event emission (preserves position) |
| `resume()` | `void` | Resume paused playback |
| `seek(time)` | `void` | Seek to a specific time in seconds |
| `getBeatsInRange(startTime, endTime)` | `SubdividedBeat[]` | Get beats in a time range |
| `getUpcomingBeats(count)` | `SubdividedBeat[]` | Get upcoming beats for pre-rendering |
| `getBeatAtTime(time)` | `SubdividedBeat \| null` | Get beat at specific time |
| `getCurrentBeat()` | `SubdividedBeat \| null` | Get the current (most recent) beat |
| `getNextBeat()` | `SubdividedBeat \| null` | Get the next beat |
| `getCurrentTime()` | `number` | Get current playback position in seconds |
| `getDuration()` | `number` | Get beat map duration in seconds |
| `getOptions()` | `Required<SubdivisionPlaybackOptions>` | Get current playback options |
| `setBeatMap(unifiedMap)` | `void` | Update the unified beat map |
| `checkButtonPress(timestamp, thresholds?)` | `ButtonPressResult` | Check tap accuracy against current subdivision's beats (no key matching, optional custom thresholds) |
| `isRunning()` | `boolean` | Check if controller is running |
| `isPaused()` | `boolean` | Check if controller is paused |
| `dispose()` | `void` | Clean up resources |

**Transition Modes:**

| Mode | Description |
|------|-------------|
| `'immediate'` | Switch subdivision instantly at current position |
| `'next-downbeat'` | Wait for the next downbeat before switching |
| `'next-measure'` | Wait for the next measure before switching |

**For usage examples:** See [features/AUDIO_ANALYSIS.md#real-time-subdivision-playground-practice-mode](features/audio/AUDIO_ANALYSIS.md#real-time-subdivision-playground-practice-mode)

**Event Types:**

The `SubdivisionBeatEvent` includes:

| Property | Type | Description |
|----------|------|-------------|
| `beat` | `SubdividedBeat` | The beat this event relates to |
| `currentSubdivision` | `SubdivisionType` | Current subdivision type being used |
| `timeUntilBeat` | `number` | Time until the beat occurs (negative if passed) |
| `audioTime` | `number` | Current audio context time in seconds |
| `type` | `'upcoming'` \| `'exact'` \| `'passed'` | Type of event |

**Constants:**

| Constant | Value | Description |
|----------|-------|-------------|
| `DEFAULT_SUBDIVISION_PLAYBACK_OPTIONS` | `{ initialSubdivision: 'quarter', transitionMode: 'immediate', ... }` | Default playback options |

### Beat Detection Utilities

*Location:* *[src/core/analysis/beat/utils/audioUtils.ts](../src/core/analysis/beat/utils/audioUtils.ts)*

| Function | Description |
|----------|-------------|
| `hzToMel(hz: number): number` | Convert Hz to Mel scale: `2595 * log10(1 + f/700)` |
| `melToHz(mel: number): number` | Convert Mel to Hz: `700 * (10^(m/2595) - 1)` |
| `resampleAudio(buffer: AudioBuffer, targetRate: number): ResampledAudio` | Resample audio to target sample rate |
| `createMelFilterbank(numBands: number, fftSize: number, sampleRate: number): Float32Array[]` | Create Mel filterbank (triangular filters) |
| `highPassFilter(signal: Float32Array, cutoff: number, sampleRate: number): Float32Array` | Apply high-pass filter to signal |
| `gaussianSmooth(signal: Float32Array, windowMs: number, sampleRate: number): Float32Array` | Gaussian smoothing on signal |
| `calculateStdDev(signal: Float32Array): number` | Calculate standard deviation of signal |
| `performFFT(samples: Float32Array): Float32Array` | Perform FFT on audio samples |
| `performSTFT(samples: Float32Array, fftSize: number, hopSize: number): STFTResult` | Perform Short-Time Fourier Transform |

### Beat Detection Constants

*Location:* *[src/core/types/BeatMap.ts](../src/core/types/BeatMap.ts)*

| Constant | Value | Description |
|----------|-------|-------------|
| `DEFAULT_BEATMAP_GENERATOR_OPTIONS` | See above | Default BeatMapGenerator options |
| `DEFAULT_BEATSTREAM_OPTIONS` | See above | Default BeatStream options |
| `BEAT_ACCURACY_THRESHOLDS` | Same as `HARD_ACCURACY_THRESHOLDS` | Accuracy thresholds in seconds (**deprecated**, use `HARD_ACCURACY_THRESHOLDS` or `getAccuracyThresholdsForPreset()`) |
| `EASY_ACCURACY_THRESHOLDS` | Easy difficulty thresholds |
| `MEDIUM_ACCURACY_THRESHOLDS` | Medium difficulty thresholds |
| `HARD_ACCURACY_THRESHOLDS` | Hard difficulty thresholds |
| `getAccuracyThresholdsForPreset(preset)` | Returns `AccuracyThresholds` | Get thresholds for a difficulty preset (`'easy'`, `'medium'`, `'hard'`, `'custom'`) |
| `validateThresholds(thresholds)` | Returns `ThresholdValidationResult` | Validate custom thresholds for correctness (checks positive values and ascending order) |
| `BEAT_DETECTION_VERSION` | `'1.0.0'` | Algorithm version |
| `BEAT_DETECTION_ALGORITHM` | `'ellis-dp-v1'` | Algorithm identifier |
| `DEFAULT_SUBDIVISION_CONFIG` | `{ beatSubdivisions: new Map(), defaultSubdivision: 'quarter' }` | Default subdivision config |
| `MAX_SUBDIVISION_DENSITY` | 4 | Maximum subdivision density (sixteenth notes) |
| `VALID_SUBDIVISION_TYPES` | `['quarter', 'half', 'eighth', 'sixteenth', 'triplet8', 'triplet4', 'dotted4', 'dotted8', 'swing', 'offbeat8', 'rest']` | All valid subdivision types |
| `isValidSubdivisionType(value)` | Returns boolean | Type guard for SubdivisionType |
| `getSubdivisionDensity(subdivision)` | Returns number | Get density multiplier (0, 0.5, 0.67, 1, 1.5, 2, 3, or 4) |
| `validateSubdivisionConfig(config)` | Throws on error | Validate subdivision config structure |
| `validateSubdivisionConfigAgainstBeats(config, totalBeats)` | Throws on error | Validate config against beat count |
| `validateSubdivisionDensity(subdivision)` | Throws on error | Validate density doesn't exceed max |
| `DEFAULT_SUBDIVISION_PLAYBACK_OPTIONS` | `{ initialSubdivision: 'quarter', transitionMode: 'immediate', anticipationTime: 2.0, timingTolerance: 0.01, userOffsetMs: 0, compensateOutputLatency: true }` | Default options for SubdivisionPlaybackController |

### OSE Parameter Modes

The Onset Strength Envelope (OSE) calculation uses several parameters that affect beat detection quality and performance. To make these parameters more accessible, the engine provides a **tiered mode system** that maps user-friendly mode names to optimized technical values.

**For comprehensive documentation including usage examples, see [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md#ose-parameter-modes)**

#### Tier 1: Primary Controls (Hop Size)

Hop size determines the time resolution of onset detection. Smaller values = more precise but slower analysis.

| Mode | Value | Description | Use Case |
|------|-------|-------------|----------|
| `'efficient'` | 10ms | Fast analysis, reduced precision | Preview mode, quick scans |
| `'standard'` | 4ms | Paper specification (Ellis 2007) | **Recommended for most use cases** |
| `'hq'` | 2ms | High quality, maximum precision | Critical timing, rhythm games |
| `'custom'` | user-defined | Custom hop size (1-50ms, clamped) | Specialized requirements |

**Default Change**: The default hop size changed from 10ms to 4ms to match the Ellis 2007 paper specification. Users who prefer the previous behavior can opt into `'efficient'` mode.

#### Tier 2: Advanced Controls

##### Mel Bands Mode

Mel bands determine the frequency resolution of onset detection. More bands = better frequency resolution but slightly slower analysis.

| Mode | Value | Description | Use Case |
|------|-------|-------------|----------|
| `'standard'` | 40 bands | Paper default, librosa default | **Recommended for most use cases** |
| `'detailed'` | 64 bands | Better frequency resolution | Complex instrumentation |
| `'maximum'` | 80 bands | Maximum detail | Orchestral, dense mixes |

##### Gaussian Smooth Mode

Gaussian smoothing determines how much the onset envelope is smoothed. More smoothing = cleaner peaks but may miss fast transients.

| Mode | Value | Description | Use Case |
|------|-------|-------------|----------|
| `'minimal'` | 10ms | Preserves fast transients | Percussive tracks, fast attacks |
| `'standard'` | 20ms | Paper default | **Recommended for most use cases** |
| `'smooth'` | 40ms | Cleaner peaks, less noise | Noisy recordings, legato passages |

#### OSE Parameter Mode Constants

*Location:* *[src/core/types/BeatMap.ts](../src/core/types/BeatMap.ts)*

| Constant | Value | Description |
|----------|-------|-------------|
| `HOP_SIZE_PRESETS` | `{ efficient: 10, standard: 4, hq: 2 }` | Preset hop size values in milliseconds |
| `MEL_BANDS_PRESETS` | `{ standard: 40, detailed: 64, maximum: 80 }` | Preset mel bands values |
| `GAUSSIAN_SMOOTH_PRESETS` | `{ minimal: 10, standard: 20, smooth: 40 }` | Preset gaussian smoothing values in milliseconds |

#### OSE Parameter Mode Helper Functions

*Location:* *[src/core/types/BeatMap.ts](../src/core/types/BeatMap.ts)*

| Function | Returns | Description |
|----------|---------|-------------|
| `getHopSizeMs(config?: HopSizeConfig)` | `number` | Convert hop size mode to actual milliseconds value. Custom values are clamped to 1-50ms. |
| `getMelBands(config?: MelBandsConfig)` | `number` | Convert mel bands mode to actual count |
| `getGaussianSmoothMs(config?: GaussianSmoothConfig)` | `number` | Convert gaussian smooth mode to actual milliseconds value |

**For detailed examples (mode-based configuration, helper functions, precedence rules):** See [features/AUDIO_ANALYSIS.md#ose-parameter-modes](features/audio/AUDIO_ANALYSIS.md#ose-parameter-modes)

## Procedural Rhythm Generation

System for generating procedural rhythm patterns from audio. Takes a `UnifiedBeatMap` (quarter note grid) and generates 3 difficulty variants (easy/medium/hard) with quantized subdivision patterns derived from multi-band transient detection.

**Pipeline flow:** `MultiBandAnalyzer` → `TransientDetector` → `RhythmQuantizer` → `PhraseAnalyzer` → `DensityAnalyzer` → `StreamScorer` → `CompositeStreamGenerator` → **`RhythmicBalancer`** → `DifficultyVariantGenerator`

**For comprehensive documentation including usage examples, see [features/AUDIO_ANALYSIS.md](features/audio/AUDIO_ANALYSIS.md)**

**For algorithm details (multi-band analysis, transient detection strategies, quantization, scoring, phrase detection), see [features/BEAT_DETECTION.md#procedural-rhythm-generation](features/audio/BEAT_DETECTION.md#procedural-rhythm-generation)**

**Also known as:** *Rhythm synthesis, procedural beat generation, auto-chart generation*

### Frequency Bands Reference

*Location:* *[src/core/analysis/beat/utils/audioUtils.ts](../src/core/analysis/beat/utils/audioUtils.ts)*

| Band | Range | Typical Content |
|------|-------|------------------|
| Low | 20Hz - 500Hz | Bass, kick drum, sub-bass |
| Mid | 500Hz - 2000Hz | Vocals, snare body, lead instruments |
| High | 2000Hz - 20000Hz | Hi-hats, cymbals, harmonics, air |

### Output Streams Reference

| Stream | Description |
|--------|-------------|
| `low` | Low-frequency band stream (bass/kick patterns) |
| `mid` | Mid-frequency band stream (vocals/snare patterns) |
| `high` | High-frequency band stream (hi-hat/cymbal patterns) |
| `composite` | Combined stream selecting best sections from each band |

### RhythmGenerator

*Location:* *[src/core/generation/RhythmGenerator.ts](../src/core/generation/RhythmGenerator.ts)*

Main orchestrator for procedural rhythm generation. Coordinates multi-band analysis, transient detection, quantization, phrase analysis, density analysis, scoring, composite generation, and difficulty variant generation.

**Constructor:**

```typescript
constructor(options?: RhythmGenerationOptions)
```

**Options (with defaults):**

| Option | Default | Description |
|--------|---------|-------------|
| `difficulty` | `'medium'` | Difficulty preset for output (`'easy'`, `'medium'`, `'hard'`) |
| `outputMode` | `'composite'` | Which stream to use (`'composite'`, `'low'`, `'mid'`, `'high'`) |
| `measureStartOffset` | `0` | Offset in beats for downbeat alignment |
| `minimumTransientIntensity` | `0.0` | Filter weak transients (0.0 = catch all) |
| `transientConfig` | `undefined` | Per-band transient detection config (see [TransientDetector](#transientdetector)) |
| `densityValidation` | `undefined` | Density validation config for quantization (see [RhythmQuantizer](#rhythmquantizer)) |
| `scoringConfig` | `undefined` | Stream scoring config for composite selection (see [StreamScorer](#streamscorer)) |
| `tempoQuantizationConfig` | `undefined` | BPM-aware quantization rules config. When undefined, default rules apply. Set `{ enabled: false }` to disable. (see [TempoAwareQuantizer](#tempoawarequantizer)) |
| `phraseAnalyzerConfig` | `undefined` | Phrase analyzer config (see [PhraseAnalyzer](#phraseanalyzer)) |
| `seed` | `undefined` | Seed for reproducibility. Passed through to DifficultyVariantGenerator for deterministic grid-lock-based distribution |
| `rhythmicBalanceConfig` | `undefined` | Configuration for rhythmic balancing (see [RhythmicBalancer](#rhythmicbalancer)). When provided, also passed to DifficultyVariantGenerator for density reduction awareness |
| `verbose` | `false` | Log progress information |
| `enableCache` | `true` | Enable caching of intermediate results |
| `cacheMaxAge` | `1800000` | Maximum cache entry age in ms (30 min) |
| `skipDifficultyVariants` | `false` | When `true`, skip generating preset difficulty variants (easy/medium/hard/natural). The composite stream and all analysis results are still produced. Used by density-based generation where preset variants are not needed. When skipped, `GeneratedRhythm.difficultyVariants` is `null`. |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `generate(audioBuffer, unifiedBeatMap, signal?, onProgress?)` | `Promise<GeneratedRhythm>` | Generate rhythm patterns from audio and beat map |
| `analyzeMultiBand(audioBuffer)` | `MultiBandResult` | Phase 1.1: Multi-band audio analysis |
| `detectTransients(multiBandResult)` | `TransientAnalysis` | Phase 1.2: Transient detection |
| `quantizeTransients(transientAnalysis, unifiedBeatMap)` | `QuantizedBandStreams` | Phase 1.3: Rhythm quantization |
| `analyzePhrases(streams)` | `PhraseAnalysisResult` | Phase 2.1: Phrase analysis |
| `analyzeDensity(quantizedStreams)` | `DensityAnalysisResult` | Phase 2.2: Density analysis |
| `scoreStreams(streams, phraseAnalysis, densityAnalysis)` | `StreamScoringResult` | Phase 3.1: Stream scoring |
| `generateComposite(streams, scoringResult, densityAnalysis)` | `CompositeStream` | Phase 3.2: Composite stream generation |
| `generateDifficultyVariants(composite, phraseAnalysis, quantizationResult)` | `DifficultyVariants` | Phase 3.3: Difficulty variant generation |
| `clearCache()` | `void` | Clear all cached results |
| `pruneExpiredCache()` | `void` | Clear expired cache entries |
| `getCacheStats()` | `CacheStats` | Get cache statistics |
| `isCached(audioId, phase)` | `boolean` | Check if phase result is cached |
| `getOptions()` | `ResolvedOptions` | Get current configuration |
| `static quickGenerate(audioBuffer, unifiedBeatMap)` | `Promise<GeneratedRhythm>` | Quick generate with default options |
| `static generateForDifficulty(audioBuffer, unifiedBeatMap, difficulty)` | `Promise<DifficultyVariant>` | Generate for specific difficulty |
| `static toJSON(rhythm)` | `string` | Export GeneratedRhythm as JSON string |
| `static fromJSON(jsonString)` | `GeneratedRhythm` | Load GeneratedRhythm from JSON string |
| `static saveToFile(rhythm, filePath)` | `Promise<void>` | Save to disk (Node.js only) |
| `static loadFromFile(filePath)` | `Promise<GeneratedRhythm>` | Load from disk (Node.js only) |

**Preset Functions:**

| Function | Returns | Description |
|----------|---------|-------------|
| `getRhythmPreset(name)` | `RhythmPresetConfig \| undefined` | Get preset configuration by name |
| `getRhythmPresetNames()` | `RhythmPresetName[]` | Get all available preset names |

**Built-in Presets:**

| Preset | Difficulty | Output Mode | Description |
|--------|------------|--------------|-------------|
| `casual` | easy | composite | Easy difficulty for relaxed gameplay |
| `standard` | medium | composite | Balanced experience for most players |
| `challenge` | hard | composite | Hard difficulty for skilled players |
| `bass` | medium | low | Focus on bass/low-frequency rhythms |

### MultiBandAnalyzer
*Location:* *[src/core/analysis/MultiBandAnalyzer.ts](../src/core/analysis/MultiBandAnalyzer.ts)*

Splits audio into multiple frequency bands and analyzes each band separately for transient detection. Each band is processed independently to detect band-specific rhythmic elements.

**For multi-band analysis approach and diagrams, see [features/BEAT_DETECTION.md#transient-detection](features/audio/BEAT_DETECTION.md#transient-detection)**

**Constructor:**

```typescript
constructor(config?: MultiBandAnalyzerConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `targetSampleRate` | 44100 | Target sample rate for analysis |
| `fftWindowSizeMs` | 23 | FFT window size in milliseconds |
| `hopSizeMs` | 10 | Hop size in milliseconds |
| `smoothWindowMs` | 10 | Gaussian smoothing window in ms |
| `peakThreshold` | 0.3 | Peak detection threshold (0.0 - 1.0) |
| `bands` | `FREQUENCY_BANDS` | Custom frequency bands |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `analyze(audioBuffer)` | `MultiBandResult` | Analyze audio across all frequency bands |

### TransientDetector
*Location:* *[src/core/analysis/beat/TransientDetector.ts](../src/core/analysis/beat/TransientDetector.ts)*

Detects transients (onsets) in audio using band-specific detection strategies. Each frequency band uses a different algorithm optimized for its typical content.

**For detection strategies (Energy, Spectral Flux, HFC) and adaptive thresholding, see [features/BEAT_DETECTION.md#detection-strategies](features/audio/BEAT_DETECTION.md#detection-strategies)**

**Detection Strategies:**

| Band | Strategy | Best For |
|------|----------|----------|
| Low | Energy-based detection | Clear kick/bass transients |
| Mid | Spectral Flux algorithm | Snare, vocals, harmonic onsets |
| High | High-Frequency Content (HFC) | Hi-hats, cymbals, air |

**Constructor:**

```typescript
constructor(config?: TransientDetectorConfig)
```

**Per-Band Default Configuration:**

| Band | Threshold | Min Interval | Adaptive | Description |
|------|-----------|--------------|----------|-------------|
| Low | 0.5 | 100ms | false | Kick drums, bass - higher threshold, longer buffer |
| Mid | 0.3 | 80ms | false | Vocals, snare - balanced detection |
| High | 0.25 | 60ms | false | Hi-hats, cymbals - lower threshold, shorter buffer |

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `baseThreshold` | 0.3 | Base threshold (fallback if per-band not specified) |
| `adaptiveThresholding` | `false` | Adjust thresholds based on local energy (disabled by default) |
| `adaptiveWindowSize` | 50 | Window size for adaptive thresholding (frames) |
| `minTransientInterval` | 0.02 | *(deprecated)* Use `bandConfig` instead |
| `bands` | `FREQUENCY_BANDS` | Custom frequency bands |
| `bandConfig` | `{ low: {...}, mid: {...}, high: {...} }` | Per-band configuration overrides |

**Non-Maximum Suppression (NMS):**

Within a buffer window (per-band `minInterval`), only the strongest transient is kept. Weaker transients are suppressed. This prevents multiple detections for the same acoustic event.

 (see [features/BEAT_DETECTION.md#transient-detection](features/audio/BEAT_DETECTION.md#transient-detection) for details)

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `detect(multiBandResult)` | `TransientAnalysis` | Detect transients from multi-band analysis |

### RhythmQuantizer
*Location:* *[src/core/analysis/beat/RhythmQuantizer.ts](../src/core/analysis/beat/RhythmQuantizer.ts)*

Translates raw transients into quantized rhythmic subdivisions that align with the beat map grid. Uses a **decide-then-quantize** architecture: grid decisions are made first (per-beat detection of 16th vs triplet), then transients are snapped from their original timestamps to the chosen grid positions. This separation allows BPM-aware rules (via [TempoAwareQuantizer](#tempoawarequantizer)) to modify grid decisions before quantization occurs, avoiding double-quantization error.

**For per-beat grid detection, density validation, and intensity filtering, see [features/BEAT_DETECTION.md#rhythm-quantization](features/audio/BEAT_DETECTION.md#rhythm-quantization)**

**Constructor:**

```typescript
constructor(config?: QuantizationConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `minimumTransientIntensity` | 0.0 | Filter transients below intensity threshold |
| `densityValidation.maxRetries` | 0 | Maximum sensitivity adjustment retries per band (opt-in) |
| `densityValidation.baseSensitivityReduction` | 0.1 | Linear reduction per retry (0.1 each time) |
| `densityValidation.maxCumulativeReduction` | 0.5 | Maximum total sensitivity reduction |
| `bands` | `FREQUENCY_BANDS` | Custom frequency bands |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `quantize(transientAnalysis, unifiedBeatMap, gridDecider?)` | `QuantizedBandStreams` | Quantize transients to beat map grid. Optional `gridDecider` callback allows BPM-aware rules to override grid decisions before quantization. |
| `decideGrids(transients, unifiedBeatMap, band)` | `GridDecision[]` | Phase 1 of decide-then-quantize: determine grid type (16th/triplet/8th) for each beat without quantizing |
| `quantizeToGrids(transients, unifiedBeatMap, band, gridDecisions)` | `GeneratedBeat[]` | Phase 2 of decide-then-quantize: snap original transients to the chosen grid positions |

**Grid Types:**

| Grid Type | Description |
|-----------|-------------|
| `straight_8th` | 8th note grid (2 divisions per beat) — used for low band and BPM-forced downgrades |
| `straight_16th` | Standard 16th note grid (4 divisions per beat) |
| `triplet_8th` | 8th note triplet grid (3 divisions per beat) |

### TempoAwareQuantizer
*Location:* *[src/core/analysis/beat/TempoAwareQuantizer.ts](../src/core/analysis/beat/TempoAwareQuantizer.ts)*

Extends the [RhythmQuantizer](#rhythmquantizer)'s decide-then-quantize architecture with BPM-aware rules that constrain grid decisions for fundamental playability. At high tempos, certain subdivisions become physically unplayable (e.g., 16th notes at 180 BPM = 83ms apart). This quantizer applies configurable rules before quantization occurs, ensuring the grid respects tempo constraints.

**Processing Flow:** `RhythmQuantizer.decideGrids()` → `TempoAwareQuantizer.applyRules()` → `quantizeToGrids()`. The `TempoAwareQuantizer` plugs into `RhythmGenerator.quantizeTransients()` via the `gridDecider` callback on `RhythmQuantizer.quantize()`. No double-quantization occurs — BPM rules modify grid decisions before any snapping happens.

**Constructor:**

```typescript
constructor(config?: TempoAwareQuantizerConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `rules` | `[HighBpmGridRestrictionRule]` | Array of `TempoQuantizationRule` instances to apply |
| `enabled` | `true` | Whether tempo-aware quantization is active |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `decideGrids(transients, unifiedBeatMap, band)` | `GridDecision[]` | Get base grid decisions from `RhythmQuantizer`, then apply all matching rules |
| `applyRules(decisions, context)` | `GridDecision[]` | Apply each applicable rule to modify grid decisions |

**TempoQuantizationRule Properties:**

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique rule identifier |
| `description` | `string` | Human-readable rule description |
| `applies(bpm, context)` | `boolean` | Whether this rule applies given the current BPM and context |
| `apply(decisions, context)` | `GridDecision[]` | Apply the rule to modify grid decisions |

**TempoRuleContext Properties:**

| Property | Type | Description |
|----------|------|-------------|
| `bpm` | `number` | Current tempo in BPM |
| `quarterNoteInterval` | `number` | Duration of a quarter note in seconds |
| `band` | `'low' \| 'mid' \| 'high'` | Frequency band being quantized |
| `transients` | `TransientResult[]` | Detected transients for the band |

**Built-in Rule: HighBpmGridRestrictionRule**

Restricts maximum grid subdivision at high tempos for playability:

| BPM Range | Restriction | Applies To |
|-----------|-------------|------------|
| > 160 BPM | `straight_16th` → `straight_8th` | `mid`, `high` bands |
| > 200 BPM | `straight_16th` → `straight_8th`, `triplet_8th` → `straight_8th` | `mid`, `high` bands |

Thresholds are configurable via `HighBpmGridRestrictionConfig`.

**Grid Confidence Handling:** When a rule overrides a grid decision, it sets `confidence: 1.0` and clears `straightAvgOffset`/`tripletAvgOffset`. This ensures the BPM-forced decision wins over auto-detected decisions during `collectGridDecisions()`.

**Default Config:** `DEFAULT_TEMPO_AWARE_CONFIG` exports a ready-to-use config with the built-in high BPM rule at default thresholds.

### PhraseAnalyzer
*Location:* *[src/core/analysis/beat/PhraseAnalyzer.ts](../src/core/analysis/beat/PhraseAnalyzer.ts)*

Analyzes quantized rhythm streams to detect duplicate multi-beat phrases. These detected phrases form a song-specific pattern library used for density enhancement.

**For phrase detection algorithm and significance scoring, see [features/BEAT_DETECTION.md#phrase-detection](features/audio/BEAT_DETECTION.md#phrase-detection)**

**Constructor:**

```typescript
constructor(config?: PhraseAnalyzerConfig)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `phraseSizes` | `[1, 2, 4, 8]` | Phrase sizes to check (in beats) |
| `minOccurrences` | 3 | Minimum occurrences for significance |
| `topSignificantCount` | 10 | Number of top phrases to include |
| `includePhrasesWithoutVariation` | `false` | Include phrases without rhythmic variation |
| `minNotesPerPhrase` | `(size) => 1 + size` | Minimum notes a phrase pattern must contain (static number or function of phrase size) |

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `analyze(streams)` | `PhraseAnalysisResult` | Analyze streams for duplicate phrases |

**Type Reference: RhythmicPhrase**

Detected rhythmic phrase with all occurrences. Used for density enhancement and pitch detection integration.

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier (hash of pattern) |
| `pattern` | `GeneratedBeat[]` | The rhythm pattern (relative to phrase start) |
| `sizeInBeats` | `number` | Size in beats: 1, 2, 4, or 8 |
| `sourceBand` | `'low' \| 'mid' \| 'high'` | Which frequency band this phrase was detected in |
| `occurrences` | `PhraseOccurrence[]` | All locations where this pattern occurs |
| `significance` | `number` | Weighted score (larger size + more occurrences = higher) |
| `hasVariation` | `boolean` | Excludes straight quarters/eighths |
| `availableForReuse` | `boolean` | Can be inserted elsewhere for density enhancement |

**Type Reference: PhraseOccurrence**

Single occurrence of a detected phrase. Timestamps enable pitch analysis of specific audio segments.

| Property | Type | Description |
|----------|------|-------------|
| `beatIndex` | `number` | Index into UnifiedBeatMap.beats[] where occurrence starts |
| `startTimestamp` | `number` | Start time in seconds (for pitch analysis reference) |
| `endTimestamp` | `number` | End time in seconds (for pitch analysis reference) |

**For phrase-level pitch correlation, see [features/BEAT_DETECTION.md#phrase-level-pitch-correlation](features/audio/BEAT_DETECTION.md#phrase-level-pitch-correlation)**

### DensityAnalyzer
*Location:* *[src/core/analysis/beat/DensityAnalyzer.ts](../src/core/analysis/beat/DensityAnalyzer.ts)*

Analyzes quantized rhythm streams to measure density and determine natural difficulty. Calculates notes per second (tempo-adjusted density) and categorizes streams as sparse, moderate, or dense. Requires BPM to convert per-beat transient counts to a tempo-independent metric.

**For density analysis and natural difficulty detection, see [features/BEAT_DETECTION.md#natural-difficulty-detection](features/audio/BEAT_DETECTION.md#natural-difficulty-detection)**

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `analyze(quantizedStreams, bpm)` | `DensityAnalysisResult` | Analyze density of quantized streams. BPM is used to convert per-beat counts to notes per second. |

**Density Categories:**

| Category | Natural Difficulty |
|----------|-------------------|
| sparse | easy |
| moderate | medium |
| dense | hard |

### StreamScorer
*Location:* *[src/core/analysis/beat/StreamScorer.ts](../src/core/analysis/beat/StreamScorer.ts)*

Scores each band stream section for rhythmic interest. Uses IOI variance, syncopation, phrase significance, and density factors.

**For scoring factors and section scoring algorithm, see [features/BEAT_DETECTION.md#scoring-and-composite-generation](features/audio/BEAT_DETECTION.md#scoring-and-composite-generation)**

**Constructor:**

```typescript
constructor(config?: Partial<StreamScorerConfig>)
```

**Config Options:**

| Option | Default | Description |
|--------|---------|-------------|
| `beatsPerSection` | `8` | Number of beats per section for scoring (2 measures in 4/4 time) |
| `ioiVarianceWeight` | `0.30` | Weight for IOI variance (rhythmic variety) in scoring |
| `syncopationWeight` | `0.30` | Weight for syncopation (offbeat emphasis) in scoring |
| `phraseSignificanceWeight` | `0.25` | Weight for phrase significance (pattern detection) in scoring |
| `densityWeight` | `0.15` | Weight for density factor (note count) in scoring |
| `offbeatGridPositions` | `{ straight_16th: [1, 3], triplet_8th: [1, 2] }` | Grid positions considered "offbeats" for syncopation scoring |
| `bandBiasWeights` | `{ low: 0.8, mid: 0.95, high: 1.0 }` | Band bias multipliers applied to final section scores (see below) |
| `bpm` | `undefined` | BPM for notes/sec density calculation. When set, density factor uses a BPM-aware bell curve (optimal ~1.0 notes/sec). Falls back to legacy notes/beat behavior when omitted. |

**Band Bias Weights:**

| Band | Type | Range | Description |
|------|------|-------|-------------|
| `low` | `number` | `0.0 - 2.0` | Bias for low/bass frequency band |
| `mid` | `number` | `0.0 - 2.0` | Bias for mid frequency band |
| `high` | `number` | `0.0 - 2.0` | Bias for high frequency band |

**Band Bias Values:**
- `1.0` = neutral (no bias)
- `> 1.0` = favor this band
- `< 1.0` = disfavor this band
- `0.0` = never select this band
- `undefined` = no bias applied (default)

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `score(streams, phraseAnalysis, densityAnalysis)` | `StreamScoringResult` | Score band streams for rhythmic interest |

**Exported Functions:**

| Function | Returns | Description |
|----------|---------|-------------|
| `getControllerModeScoringDefaults(controllerMode)` | `StreamScorerConfig` | Get default scoring config for a controller mode. Returns mode-specific factor weights with shared band bias defaults |

**Controller Mode Scoring Defaults:**

Factor weights vary per controller mode (band bias weights are shared):

| Controller Mode | `ioiVarianceWeight` | `syncopationWeight` | `phraseSignificanceWeight` | `densityWeight` |
|-----------------|--------------------:|--------------------:|---------------------------:|----------------:|
| DDR | 0.20 | 0.15 | 0.35 | 0.30 |
| Guitar Hero | 0.30 | 0.30 | 0.25 | 0.15 |
| Tap | 0.30 | 0.20 | 0.30 | 0.20 |

**Scoring Factors:**

| Factor | Description |
|--------|-------------|
| `ioiVariance` | Inter-Onset Interval variance (timing variety) |
| `syncopationLevel` | Weighting for offbeat transients |
| `phraseSignificance` | Significance of detected phrases in section |
| `densityFactor` | BPM-aware bell curve for optimal density scoring (notes/sec). Optimal density ~1.0 notes/sec when BPM is configured. |

### CompositeStreamGenerator
*Location:* *[src/core/analysis/beat/CompositeStreamGenerator.ts](../src/core/analysis/beat/CompositeStreamGenerator.ts)*

Creates a composite stream by slicing together the highest-scoring sections from each band. The composite represents the most interesting rhythm patterns across all frequency bands. Density is calculated as `totalBeats / trackDurationSeconds` using the actual audio duration from `unifiedBeatMap.duration`.

**For composite stream generation algorithm, see [features/BEAT_DETECTION.md#composite-stream-generation](features/audio/BEAT_DETECTION.md#composite-stream-generation)**

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `generate(streams, scoringResult, densityAnalysis)` | `CompositeStream` | Generate composite from best sections |

### RhythmicBalancer
*Location:* *[src/core/analysis/beat/RhythmicBalancer.ts](../src/core/analysis/beat/RhythmicBalancer.ts)*

Post-processing step that enforces metric structure and downbeat anchoring on the composite stream. Operates between `CompositeStreamGenerator` and `DifficultyVariantGenerator` in the pipeline. Ensures every chart has a solid rhythmic foundation — downbeats where players expect them, and density reduction that preserves structural beats over decorative ones.

**Processing order:**
1. `shiftLoneSubdivisionNotes()` — Move lone offbeat notes to downbeats
2. `fillEmptyMeasures()` — Ensure every measure has a beat
3. `enforceDownbeatProximity()` — Ensure upbeats have nearby downbeats
4. `removeMarginNotes()` — Remove beats within start/end audio margin

Modified beats are tagged with a `balancerAction` field so the UI can visually distinguish balancer-modified beats from naturally detected ones.

**Constructor:**

```typescript
constructor(config?: Partial<RhythmicBalanceConfig>)
```

**RhythmicBalanceConfig Properties:**

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `strongBeatEmphasis` | `'natural' \| 'backbeat' \| 'neutral'` | `'natural'` | Which beats are "strong" for density reduction priority. Derives grouping from time signature automatically |
| `downbeatProximityRange` | `number` | `2` | Max distance in quarter-note beats from an upbeat note to the nearest downbeat. 0 = same beat only, 1 = one beat, 1.5 = one beat (half-beat increments supported), 4 = same measure. Supports whole beats and 0.5 increments; intermediate fractional values are rounded down to the nearest supported step (e.g., 1.7 behaves like 1.5) |
| `fillEmptyMeasures` | `boolean` | `true` | Whether to fill empty measures with a beat on beat 1 downbeat |
| `addedBeatIntensity` | `number` | `0.45` | Intensity for beats added by the balancer. Lower than detected beats so they're removable during density reduction |
| `marginSeconds` | `number` | `0.5` | Minimum distance in seconds from the start/end of audio where notes are allowed. Beats within this margin are removed. 0 = disabled |

**Strong Beat Emphasis Modes:**

| Mode | 4/4 Example | 9/8 Example | Description |
|------|-------------|-------------|-------------|
| `'natural'` | Beats 1, 3 (positions 0, 2) | Beats 1, 4, 7 (positions 0, 3, 6) | Emphasize natural metric accents |
| `'backbeat'` | Beats 2, 4 (positions 1, 3) | Beats 2, 3, 5, 6, 8, 9 | Emphasize weak positions within metric groups |
| `'neutral'` | None | None | No positional preference |

**Time Signature Awareness:** Metric grouping is auto-derived from `beatsPerMeasure`: divisible by 3 → groups of 3 (compound meter), otherwise groups of 2 (simple meter). Uses `unifiedBeatMap.beats[beatIndex].measureNumber` and `beatInMeasure` for any time signature including mid-song changes.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `balance(composite, unifiedBeatMap)` | `BalanceResult` | Balance composite stream to enforce metric structure; returns balanced composite with statistics |
| `getConfig()` | `RhythmicBalanceConfig` | Get current configuration |

**BalancerAction Type:**

Describes what action the balancer took on a beat (tagged on `CompositeBeat.balancerAction`).

| Value | Description |
|-------|-------------|
| `undefined` | Beat was not modified by the balancer |
| `'shifted_to_downbeat'` | Lone offbeat note moved to the downbeat position |
| `'empty_measure_fill'` | Beat added to fill an otherwise empty measure |
| `'proximity_shift'` | Upbeat note shifted to downbeat (no nearby downbeat) |
| `'margin_removal'` | Beat removed for being within the start/end audio margin |

**BalanceStats Properties:**

| Property | Type | Description |
|----------|------|-------------|
| `shiftedToDownbeat` | `number` | Number of lone offbeat notes shifted to downbeats |
| `emptyMeasuresFilled` | `number` | Number of empty measures filled with a downbeat |
| `proximityShifts` | `number` | Number of upbeat notes shifted due to missing nearby downbeat |
| `beatsAdded` | `number` | Total beats added by the balancer (filled measures only) |
| `beatsShifted` | `number` | Total beats modified by the balancer (shifts) |
| `marginRemovals` | `number` | Total beats removed for being within the start/end audio margin |

**BalanceResult Properties:**

| Property | Type | Description |
|----------|------|-------------|
| `composite` | `CompositeStream` | The balanced composite stream with tagged beats |
| `stats` | `BalanceStats` | Statistics about what the balancer did |

**Helper Functions (exported):**

| Function | Returns | Description |
|----------|---------|-------------|
| `getMetricGroupSize(beatsPerMeasure)` | `number` | Returns 3 for compound meter, 2 for simple meter |
| `isMetricStrongBeat(beatInMeasure, groupSize)` | `boolean` | Check if position is a strong beat in its group |
| `isMetricWeakBeat(beatInMeasure, groupSize)` | `boolean` | Check if position is a weak beat in its group |
| `isStrongBeatForEmphasis(beatInMeasure, beatsPerMeasure, emphasis)` | `boolean` | Check if beat is "strong" based on emphasis mode |
| `findActiveSegment(segments, beatIndex)` | `DownbeatSegment` | Find the active segment for a beat index |
| `getControllerModeBalanceDefaults(controllerMode)` | `RhythmicBalanceConfig` | Get default balance config for a controller mode (`'ddr'`, `'guitar_hero'`, `'tap'`). Each mode has tailored `downbeatProximityRange`: DDR=1, Guitar Hero=2, Tap=1.5 |

**Controller Mode Balance Defaults:**

| Controller Mode | `strongBeatEmphasis` | `downbeatProximityRange` | `fillEmptyMeasures` | `addedBeatIntensity` |
|-----------------|---------------------|--------------------------|---------------------|----------------------|
| DDR | `'natural'` | `1` | `true` | `0.45` |
| Guitar Hero | `'natural'` | `2` | `true` | `0.45` |
| Tap | `'natural'` | `1.5` | `true` | `0.45` |

### DifficultyVariantGenerator
*Location:* *[src/core/analysis/beat/DifficultyVariantGenerator.ts](../src/core/analysis/beat/DifficultyVariantGenerator.ts)*

Generates preset difficulty variants (easy/medium/hard/natural) and density-based custom variants from the composite stream. Uses **global target-based density control** that calculates the exact beat count needed from the target density range, then distributes across indices. Employs a grid lock mechanism to ensure all density operations respect the single-grid-per-beat rule. Density is measured in notes per second as `beats.length / unifiedBeatMap.duration`.

**For variant generation strategy, simplification rules, and density enhancement, see [features/BEAT_DETECTION.md#difficulty-variant-generation](features/audio/BEAT_DETECTION.md#difficulty-variant-generation)**

**For density-based generation, see [Density-Based Generation](#density-based-generation)**

**Rhythmic Balance Integration:**

When `rhythmicBalanceConfig` is provided, the generator uses it `strongBeatEmphasis` setting to determine which beats are structurally important during density reduction. This affects two key methods:

**`isStrongBeat(beatIndex)`** — Time-signature-aware strong beat detection. Uses `unifiedBeatMap.downbeatConfig.segments` to derive `beatsPerMeasure` for the beat's segment, then applies the emphasis mode:
- `'natural'`: Emphasize metric strong beats (e.g., 4/4 → positions 0, 2; 9/8 → positions 0, 3, 6)
- `'backbeat'`: Emphasize metric weak beats (e.g., 4/4 → positions 1, 3)
- `'neutral'`: No positional preference (all beats return `false`)

**`calculateRemovalPriority()`** — Enhanced with structural importance bonuses:
- Strong beat bonus: +0.3 (zeroed in `'neutral'` mode)
- Downbeat bonus: +0.2 (gridPosition 0)
- **Only-downbeat-in-measure bonus: +0.2** — stacks on downbeat bonus for beats that are the sole downbeat in their measure (highest protection)
- Intensity contribution: +intensity × 0.3
- Phrase membership bonus: +0.15 (max)
- Offbeat penalty: -0.1 (gridPosition 1 or 3)

#### Preset Variant Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `generate(composite, phraseAnalysis, gridDecisions)` | `DifficultyVariants` | Generate 4 difficulty variants (easy, medium, hard, natural) |

#### Density-Based Variant Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `generateAtDensity(composite, config, unifiedBeatMap, phraseAnalysis?, gridDecisions?)` | `DifficultyVariant` | Generate a single variant at a target density with independent quantization control |
| `generateAtDensities(composite, configs, unifiedBeatMap, phraseAnalysis?, gridDecisions?)` | `Map<string, DifficultyVariant>` | Generate multiple density-based variants in one call |

#### Helper Functions (exported)

| Function | Returns | Description |
|----------|---------|-------------|
| `deriveAllowedGridTypes(config, bpm)` | `ExtendedGridType[]` | Derive effective allowed grid types from a `DensityGenerationConfig` and BPM |
| `calculateMaxAchievableDensity(allowedGridTypes, bpm)` | `number` | Calculate theoretical max notes/second for given grid types and BPM |

#### Difficulty Levels

`DifficultyLevel` is `'easy' | 'medium' | 'hard' | 'natural' | 'custom'`.

- **Preset levels** (`PresetDifficultyLevel`): `'easy' | 'medium' | 'hard' | 'natural'` — used by `generate()` with tightly coupled subdivision limits and density targets.
- **Custom level** (`'custom'`): used by `generateAtDensity()` for density-based variants. Parameters come from `DensityGenerationConfig` at generation time, not from static `SUBDIVISION_LIMITS`.

**Subdivision Limits by Difficulty (tempo-aware):**

| Difficulty | BPM < 70 | 70 ≤ BPM ≤ 120 | BPM > 120 |
|------------|----------|----------------|-----------|
| Easy | `straight_4th`, `quarter_triplet` | `straight_4th`, `quarter_triplet` | `straight_4th`, `quarter_triplet` |
| Medium | `straight_8th`, `quarter_triplet` | `straight_8th`, `quarter_triplet` | `straight_8th`, `quarter_triplet` |
| Hard | All types | `straight_8th`, `quarter_triplet` | `straight_8th`, `quarter_triplet` |
| Natural | All types | All types | All types |
| Custom | *From `DensityGenerationConfig`* | *From `DensityGenerationConfig`* | *From `DensityGenerationConfig`* |

**BPM thresholds:** Easy has no tempo variation (always quarter notes). Medium has no tempo variation (always 8th notes). Hard restricts 16th/triplet at ≥70 BPM. Use `getTempoAwareAllowedGridTypes(difficulty, bpm)` for tempo-aware limits.

#### Variant Generation Strategy (Presets)

| Natural Difficulty | Easy Variant | Medium Variant | Hard Variant | Natural Variant |
|-------------------|--------------|----------------|--------------|----------------|
| easy | Unedited | Global target-based enhancement | Global target-based enhancement | Unedited composite |
| medium | Target-count reduction | Unedited | Global target-based enhancement | Unedited composite |
| hard | Target-count reduction + grid conversion | Target-count reduction + grid conversion | Unedited (+ grid conversion at ≥70 BPM) | Unedited composite |

### Density-Based Generation

Generates a single difficulty variant at a time with granular, independent control over **target density** (notes/second) and **max quantization grid**. Provides a continuous spectrum of difficulty alongside the existing easy/medium/hard/natural presets.

#### DensityGenerationConfig

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `targetDensity` | `number` | Yes | Target density in notes per second |
| `maxGridType` | `ExtendedGridType` | Yes | Maximum quantization grid allowed (independent of density). See [maxGridType Hierarchy](#maxgridtype-hierarchy) for allowed types |
| `bpmBasedQuantization` | `boolean` | No | When true, apply BPM-based restrictions on top of `maxGridType` (see [BPM-Based Quantization](#bpm-based-quantization-optional)). When false, only `maxGridType` is enforced regardless of BPM |
| `restrictBpm` | `number` | No | BPM threshold for restricting `straight_16th` and `triplet_8th` to `straight_8th` (only used when `bpmBasedQuantization` is true) |
| `quarterNoteBpm` | `number` | No | BPM threshold for restricting `straight_8th` to `straight_4th` (only used when `bpmBasedQuantization` is true) |

#### maxGridType Hierarchy

The `maxGridType` parameter determines which grid types are allowed. Each level permits itself and all coarser grid types:

| `maxGridType` | Positions/Beat | Derived Allowed Grid Types |
|---------------|---------------|---------------------------|
| `straight_4th` | 1 | `[straight_4th]` |
| `straight_8th` | 2 | `[straight_8th, quarter_triplet]` |
| `quarter_triplet` | 1 | `[quarter_triplet, straight_8th]` |
| `triplet_8th` | 3 | `[triplet_8th, straight_8th, quarter_triplet]` |
| `straight_16th` | 4 | `[straight_16th, triplet_8th, straight_8th, quarter_triplet]` |

Computed by `deriveAllowedGridTypes(config, bpm)`.

#### BPM-Based Quantization (optional)

When `bpmBasedQuantization: true`, additional BPM thresholds restrict the derived grid types:

| BPM Range | Restriction |
|-----------|-------------|
| `BPM >= restrictBpm` (default 70) | Remove `straight_16th` and `triplet_8th` |
| `BPM > quarterNoteBpm` (default 120) | Remove `straight_8th` (only `straight_4th` and `quarter_triplet` remain) |

When `bpmBasedQuantization: false` (default), only `maxGridType` is enforced regardless of BPM.

#### Density Adjustment Strategy

`generateAtDensity()` compares the composite's current density (`beats.length / durationSeconds`) to the target:

| Current vs Target | Action | Method Used |
|-------------------|--------|-------------|
| Current > target | Simplification | `simplifyBeats()` with `allowedGridTypes` + `targetDensity` overrides |
| Current < target | Enhancement | `enhanceBeats()` with `allowedGridTypes` + `targetDensity` overrides |
| Within 10% | Grid restriction only | `simplifyBeats()` to remove disallowed grid types |
| Target > max achievable | Best-effort clamping | Target clamped to `calculateMaxAchievableDensity()`, `densityClamped` warning set |

Max achievable density is calculated as `maxPositionsPerBeat / quarterNoteInterval` where `quarterNoteInterval = 60 / bpm`.

#### API Surface

Density-based methods are documented in the [Density-Based Variant Methods](#density-based-variant-methods) table above. The existing `map()` method delegates to `mapVariant()` internally — for `'custom'` difficulty variants, pattern selection defaults to `'medium'` pattern difficulty.

Both `LevelGenerator.generateAtDensities()` and `DifficultyVariantGenerator.generateAtDensities()` reuse the existing rhythm and pitch analysis pipeline. Rhythm is generated once and shared across all configs in the batch method. The returned `GeneratedLevel` is fully compatible with all downstream consumers — no new types needed.

#### Custom Variant Properties

Density-based variants return a standard `DifficultyVariant` with `difficulty: 'custom'`. Key behaviors:
- `editType`: `'simplified'` (density reduced), `'interpolated'` (density increased), or `'none'` (grid restriction only)
- `editAmount`: 0–1 indicating how much was changed
- Strong beat protection always applies during simplification (structural backbone preserved)
- `enforceSingleGridPerBeat()` runs on the result to ensure single-grid consistency

---

## Pitch Detection & Button Mapping

This section covers pitch detection, melody analysis, button mapping, and level generation for rhythm games. These components work together to create playable rhythm game charts from audio.

*Also known as: melody extraction, fundamental frequency estimation, key assignment, chart generation*

> **Standalone vs. Beat-Aligned Pitch Analysis**
>
> For pitch analysis without beat detection, use [`PitchAnalyzer`](#pitchanalyzer) — it provides full-track pitch detection with contour analysis directly from raw audio.
>
> For rhythm game chart generation that requires pitch aligned to beats, use `PitchBeatLinker` + `MelodyContourAnalyzer` (documented in this section).

**For pitch detection algorithms (pYIN with HMM), see [features/BEAT_DETECTION.md#pitch-detection](features/audio/BEAT_DETECTION.md#pitch-detection)**

**For controller mode strategies (DDR, Guitar Hero), see [features/BEAT_DETECTION.md#button-mapping-strategies](features/audio/BEAT_DETECTION.md#button-mapping-strategies)**

**For melody contour analysis approach, see [features/BEAT_DETECTION.md#melody-contour](features/audio/BEAT_DETECTION.md#melody-contour)**

**For usage examples, see [features/BEAT_DETECTION.md#level-generation-examples](features/audio/BEAT_DETECTION.md#level-generation-examples)**

### Controller Modes

The button mapper supports three controller styles:

| Mode | Buttons | Axes | Pitch Expression | See Details |
|------|---------|------|------------------|-------------|
| DDR | up, down, left, right | 2 (vertical + horizontal) | Vertical: up→high, down→low; Horizontal: left→low, right→high | [BEAT_DETECTION.md#ddr-mode](features/audio/BEAT_DETECTION.md#ddr-mode) |
| Guitar Hero | 1, 2, 3, 4, 5 | 1 (horizontal only) | Fretboard metaphor: 1→lowest pitch, 5→highest pitch | [BEAT_DETECTION.md#guitar-hero-mode](features/audio/BEAT_DETECTION.md#guitar-hero-mode) |
| Tap | tap | 0 | None — skips pitch detection entirely, all beats are simple taps | [BEAT_DETECTION.md#tap-mode](features/audio/BEAT_DETECTION.md#tap-mode) |

### PitchDetector

*Location:* *[src/core/analysis/PitchDetector.ts](../src/core/analysis/PitchDetector.ts)*

Detects the fundamental frequency (pitch) of audio signals over time using the pYIN algorithm (probabilistic YIN with HMM tracking).

*Also known as: pitch detection, melody extraction, fundamental frequency estimation, f0 estimation*

#### Class: `PitchDetector`

**Constructor:**
```typescript
new PitchDetector(config?: Partial<PitchDetectorConfig>)
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `detect(audioBuffer)` | `PitchResult[]` | Detect pitch across the entire audio buffer |
| `detectAt(audioBuffer, timestamp)` | `PitchResult` | Detect pitch at a specific timestamp |

#### PitchDetectorConfig Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `minFrequency` | number | 80 | Minimum frequency to detect in Hz (low guitar) |
| `maxFrequency` | number | 1000 | Maximum frequency to detect in Hz (high vocals) |
| `frameSize` | number | 2048 | Frame size in samples (~46ms at 44.1kHz) |
| `hopSize` | number | 512 | Hop size in samples (~12ms at 44.1kHz) |
| `voicingThreshold` | number | 0.2 | Probability threshold for voiced/unvoiced decision |
| `transitionPenalty` | number | 0.5 | Penalty for large pitch jumps in HMM |
| `selfTransitionProbability` | number | 0.99 | Probability of staying in same pitch state |
| `yinThreshold` | number | 0.1 | Threshold for accepting pitch candidates |
| `targetSampleRate` | number | 44100 | Target sample rate for analysis |

#### PitchResult Properties

| Property | Type | Description |
|----------|------|-------------|
| `timestamp` | number | Timestamp in seconds |
| `frequency` | number | Detected frequency in Hz (0 if no pitch) |
| `probability` | number | Probability from pYIN HMM (0-1) |
| `isVoiced` | boolean | Whether this frame contains a detectable pitch |
| `midiNote` | number \| null | MIDI note number (null if unvoiced) |
| `noteName` | string \| null | Note name e.g., "C4", "F#5" (null if unvoiced) |
| `alternativeHypotheses` | array | Alternative hypotheses for debugging (optional) |

### EssentiaPitchDetector

*Location:* *[src/core/analysis/EssentiaPitchDetector.ts](../src/core/analysis/EssentiaPitchDetector.ts)*

Pitch detection using Essentia.js WebAssembly algorithms. Provides 6 different algorithms including industry-standard options for polyphonic music (PredominantPitchMelodia) and neural network models (CREPE).

Produces the same `PitchResult[]` output as `PitchDetector` for drop-in compatibility with `PitchBeatLinker`.

*Also known as: essentia pitch detection, WASM pitch detection, polyphonic pitch extraction*

#### EssentiaPitchAlgorithm

Available pitch detection algorithms, separated by category:

**Built-in WASM algorithms** (no external model files required — compiled into `essentia-wasm.wasm`):

| Algorithm | Best For | Returns Confidence? | Polyphonic? |
|-----------|----------|-------------------|-------------|
| `pitch_melodia` | Standard monophonic melody extraction **(Recommended default)** | Yes (`pitchConfidence[]`) | Single F0 |
| `pitch_melodia` | Standard monophonic melody extraction | Yes (`pitchConfidence[]`) | Single F0 |
| `pitch_yin_probabilistic` | WASM-accelerated pYIN (same algo as `PitchDetector`, C++ speed) | Yes (`voicedProbabilities[]`) | Single F0 |
| `multipitch_melodia` | Multiple simultaneous F0 contours (MELODIA) | No | Multi F0 |
| `multipitch_klapuri` | Harmonic summation multi-pitch detection | No | Multi F0 |

**External model algorithm** (uses `DEFAULT_CREPE_MODEL_URL` by default; override via `crepeModelUrl`):

| Algorithm | Best For | Returns Confidence? | Polyphonic? |
|-----------|----------|-------------------|-------------|
| `pitch_crepe` | Neural network pitch detection (high accuracy) | Yes (per-frame) | Single F0 |

#### Class: `EssentiaPitchDetector`

**Static Factory:**
```typescript
static async create(config?: Partial<EssentiaPitchDetectorConfig>): Promise<EssentiaPitchDetector>
```

Uses a static factory pattern (same as `MusicClassifier`) to handle async WASM module loading. The constructor is private — always use `EssentiaPitchDetector.create()`.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `detectSignal(signal, sampleRate)` | `PitchResult[]` | Detect pitch using the configured algorithm |
| `getConfig()` | `EssentiaPitchDetectorConfig` | Get the current configuration |

#### EssentiaPitchDetectorConfig Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `algorithm` | `EssentiaPitchAlgorithm` | `'pitch_melodia'` | Pitch detection algorithm to use |
| `minFrequency` | number | 80 | Minimum frequency to detect in Hz |
| `maxFrequency` | number | 20000 | Maximum frequency to detect in Hz |
| `frameSize` | number | 2048 | Frame size in samples (~46ms at 44.1kHz) |
| `hopSize` | number | 128 | Hop size in samples (~2.9ms at 44.1kHz). Essentia prefers finer hop sizes than pYIN's 512. |
| `targetSampleRate` | number | 44100 | Target sample rate for analysis |
| `crepeModelUrl` | string | `DEFAULT_CREPE_MODEL_URL` | URL to CREPE TFJS model (only for `pitch_crepe`). Omit to use the default Arweave-hosted model. |

#### Algorithm Output Behavior

**Single-F0 algorithms** (`pitch_melodia`, `pitch_yin_probabilistic`):
- Return one frequency per frame. Voiced frames have `frequency > 0`; unvoiced frames have `frequency === 0`.
- `pitch_melodia` maps `pitchConfidence[]` to `probability`.
- `pitch_yin_probabilistic` maps `voicedProbabilities[]` to `probability`, with voiced threshold at 0.5.

**Multi-pitch algorithms** (`multipitch_melodia`, `multipitch_klapuri`):
- Return multiple frequencies per frame. The lowest (most fundamental) is used as the primary `frequency`.
- Additional pitches are stored in `alternativeHypotheses: { frequency, probability }[]`.
- `probability` defaults to `1.0` for voiced frames (no confidence array returned).

**CREPE** (`pitch_crepe`):
- Operates at 16kHz with 1024-sample frames internally (signal is resampled automatically).
- Outputs a 360-bin pitch distribution (10 cents per bin, C1 ≈ 32.7 Hz to ~2093 Hz).
- Uses weighted centroid of the distribution for frequency; max bin probability for confidence.
- Frames with max probability below 0.3 are considered unvoiced.

### PitchBeatLinker

*Location:* *[src/core/generation/PitchBeatLinker.ts](../src/core/generation/PitchBeatLinker.ts)*

Links pitch detection to rhythm beat timestamps. Performs full-spectrum pitch detection on the unfiltered audio signal, then matches pitch frames to composite beat timestamps.

*Also known as: beat-timestamped pitch detection, pitch-to-rhythm linking*

**For pitch detection approach, see [features/BEAT_DETECTION.md#beat-timestamped-pitch](features/audio/BEAT_DETECTION.md#beat-timestamped-pitch)**

#### Class: `PitchBeatLinker`

**Constructor:**
```typescript
new PitchBeatLinker(config?: PitchBeatLinkerConfig)
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `linkWithComposite(compositeStream, audioBuffer)` | `Promise<PitchAtBeat[]>` | Runs full-spectrum pitch detection and matches to composite beat timestamps |
| `deriveVariantPitches(variant, compositePitches)` | `PitchAtBeat[]` | Derives pitches for a difficulty variant from composite pitches |
| `deriveAllVariantPitches(difficultyVariants, compositePitches)` | `{ easy, medium, hard }` | Derives pitches for all difficulty variants at once |

#### PitchAtBeat Properties

| Property | Type | Description |
|----------|------|-------------|
| `beatIndex` | number | Index into the beat stream |
| `timestamp` | number | Timestamp in seconds |
| `band` | string | Which band stream ('low', 'mid', 'high') |
| `pitch` | PitchResult \| null | Detected pitch (null if no pitch) |
| `direction` | string | Direction from previous beat ('up', 'down', 'stable', 'none') |
| `intervalFromPrevious` | number | Interval in semitones from previous beat |
| `intervalCategory` | string | Categorized interval ('unison', 'small', 'medium', 'large', 'very_large') |

### MelodyContourAnalyzer

*Location:* *[src/core/analysis/MelodyContourAnalyzer.ts](../src/core/analysis/MelodyContourAnalyzer.ts)*

Analyzes pitch data to extract melodic contour information for button mapping. Calculates direction, interval categories, and segment detection.

*Also known as: pitch direction analysis, interval analysis, melody segment detection*

**For pitch-to-pitch comparison approach, see [features/BEAT_DETECTION.md#melody-contour](features/audio/BEAT_DETECTION.md#melody-contour)**

#### Class: `MelodyContourAnalyzer`

**Constructor:**
```typescript
new MelodyContourAnalyzer(config?: Partial<MelodyContourAnalyzerConfig>)
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `analyze(compositePitches)` | `MelodyContourAnalysisResult` | Analyze composite pitch data for melody contour |

#### MelodyContourAnalysisResult Properties

| Property | Type | Description |
|----------|------|-------------|
| `pitchByBeat` | PitchAtBeat[] | Updated pitch-by-beat with direction and interval |
| `melodyContour` | MelodyContour | Melody contour from composite pitches |
| `directionStats` | DirectionStats | Direction statistics (up/down/stable/none counts) |
| `intervalStats` | IntervalStats | Interval statistics by category |

#### IntervalCategory Values

| Category | Semitones | Musical Interval |
|----------|-----------|------------------|
| unison | 0 | Same note |
| small | 1-2 | Minor/major 2nd |
| medium | 3-4 | Minor/major 3rd |
| large | 5-7 | 4th, tritone, 5th |
| very_large | 8+ | 6th, 7th, octave+ |

### ButtonMapper

*Location:* *[src/core/generation/ButtonMapper.ts](../src/core/generation/ButtonMapper.ts)*

Maps pitch analysis to button assignments for rhythm games. Uses pitch detection, pattern library, and probability-based blending to assign buttons.

*Also known as: key assignment, chart generation, button pattern mapping*

**For DDR and Guitar Hero strategies, see [features/BEAT_DETECTION.md#button-mapping-strategies](features/audio/BEAT_DETECTION.md#button-mapping-strategies)**

#### Class: `ButtonMapper`

**Constructor:**
```typescript
new ButtonMapper(config: Partial<ButtonMappingConfig>)
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `map(generatedRhythm, difficulty, pitchAnalysis?)` | `MappedLevelResult` | Map buttons for a preset difficulty variant (delegates to `mapVariant()`) |
| `mapVariant(variant, rhythmMetadata, pitchAnalysis?)` | `MappedLevelResult` | Map buttons for any variant directly (including `'custom'` density variants) |

#### MappedLevelResult Properties

| Property | Type | Description |
|----------|------|-------------|
| `variant` | DifficultyVariant | The difficulty variant with keys assigned |
| `rhythmMetadata` | RhythmMetadata | Original rhythm metadata preserved |
| `buttonMetadata` | ButtonMappingMetadata | Button mapping metadata |
| `keyAssignments` | `Map<number, string>` | Per-beat key assignments (beat index → button key) |
| `mappingSources` | `Map<number, 'pitch' \| 'pattern'>` | Per-beat mapping source |
| `mappingPatternIds` | `Map<number, string \| undefined>` | Per-beat pattern IDs (undefined for pitch-sourced beats) |

#### ButtonMappingMetadata Properties

| Property | Type | Description |
|----------|------|-------------|
| `controllerMode` | string | Controller mode used ('ddr', 'guitar_hero', or 'tap') |
| `keysUsed` | string[] | All unique keys used in the chart |
| `pitchInfluencedBeats` | number | Number of beats influenced by pitch |
| `patternInfluencedBeats` | number | Number of beats from pattern library |
| `patternsUsed` | string[] | IDs of patterns used |
| `buttonDistribution` | `Map<string, number>` | Statistics about button distribution |
| `directionStats` | object | Direction statistics (if pitch analysis provided) |
| `intervalStats` | object | Interval statistics (if pitch analysis provided) |
| `bandStats` | object | Band statistics (if pitch analysis provided) |
| `patternPlacements` | object[] | Optional. Array of `{ patternId, startIndex, length }` groups for UI visualization of full pattern sequences |

### Button Mapping Configuration

*Location:* *[src/core/types/ButtonMapping.ts](../src/core/types/ButtonMapping.ts)*

**Deterministic behavior:** When a `seed` is provided in the config, all random choices (pattern selection, variation button picks) become deterministic via MurmurHash. The same seed + same rhythm + same config always produces identical button assignments. When no seed is provided, `Math.random()` is used (non-deterministic).

#### ButtonMappingConfig Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `difficulty` | DifficultyPreset | 'medium' | Difficulty preset |
| `controllerMode` | ControllerMode | 'ddr' | Controller mode ('ddr', 'guitar_hero', or 'tap') |
| `pitchInfluenceWeight` | number | 1.0 | How strongly pitch affects buttons (0-1) |
| `emphasizeDownbeats` | boolean | true | Emphasize downbeats with specific patterns |
| `emphasizeSyncopation` | boolean | false | Emphasize syncopated beats |
| `consecutiveSameKeyLimit` | number | 8 | Max consecutive same-key repeats |
| `patternMemory` | number | 4 | Measures to look back for avoiding repetition |
| `useRhythmBand` | boolean | true | Use same band that won rhythm slicing |
| `seed` | `string?` | `undefined` | Optional seed for deterministic pattern selection and variation. When provided, the same seed always produces the same button assignments. When undefined, pattern selection is non-deterministic. |

#### Consecutive Key Limits by Difficulty

| Difficulty | Limit |
|------------|-------|
| easy | 12 |
| medium | 8 |
| hard | 6 |

### LevelGenerator

*Location:* *[src/core/generation/LevelGenerator.ts](../src/core/generation/LevelGenerator.ts)*

Main orchestrator for complete rhythm game level generation. Combines rhythm generation, pitch analysis, button mapping, and conversion into a complete playable level.

*Also known as: chart generator, level orchestrator*

**For full workflow example, see [features/BEAT_DETECTION.md#level-generation-examples](features/audio/BEAT_DETECTION.md#level-generation-examples)**

#### Class: `LevelGenerator`

**Constructor:**
```typescript
new LevelGenerator(options: LevelGenerationOptions)
```

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `generate(audioBuffer, unifiedBeatMap, progressCallback?)` | Promise\<GeneratedLevel\> | Generate a complete level |
| `generateAllDifficulties(audioBuffer, unifiedBeatMap, progressCallback?)` | Promise\<AllDifficultiesResult\> | Generate levels for all 3 difficulties |
| `generateAtDensity(audioBuffer, unifiedBeatMap, config, progressCallback?, signal?)` | Promise\<GeneratedLevel\> | Generate a level at a specific density with independent quantization control |
| `generateAtDensities(audioBuffer, unifiedBeatMap, configs, progressCallback?, signal?)` | Promise\<Map<string, GeneratedLevel\>\> | Generate multiple density-based levels in one call |
| `clearCache()` | void | Clear cached intermediate results |
| `getCacheStats()` | LevelCacheStats | Get cache statistics |

#### LevelGenerationOptions Properties

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `difficulty` | DifficultyPreset | required | Target difficulty |
| `controllerMode` | ControllerMode | 'ddr' | Controller mode |
| `rhythm` | Partial\<RhythmGenerationOptions\> | {} | Rhythm generation settings |
| `buttons` | Partial\<ButtonMappingConfig\> | {} | Button mapping settings |
| `seed` | string | undefined | Seed for reproducibility. Passed through to RhythmGenerator and ButtonMapper for fully deterministic generation |

#### GeneratedLevel Properties

| Property | Type | Description |
|----------|------|-------------|
| `chart` | ChartedBeatMap | The playable chart ready for BeatStream |
| `variant` | DifficultyVariant | The selected difficulty variant with keys |
| `rhythm` | GeneratedRhythm | Original rhythm generation output |
| `pitchAnalysis` | MelodyContourAnalysisResult \| null | Pitch analysis results (null if weight=0) |
| `metadata` | LevelMetadata | Combined metadata |

### BeatConverter

*Location:* *[src/core/generation/BeatConverter.ts](../src/core/generation/BeatConverter.ts)*

Converts procedural generation output (GeneratedBeat[]) to ChartedBeatMap format for compatibility with BeatStream.

*Also known as: chart converter, beat map converter*

#### Class: `BeatConverter`

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `convertToChartedBeatMap(variant, unifiedBeatMap, keyAssignments, metadata, mappingSources?, mappingPatternIds?)` | ChartedBeatMap | Convert variant to playable chart with optional per-beat mapping source tracking |
| `convertWithOptions(variant, options)` | ChartedBeatMap | Convert with options object |

#### ChartedBeatMap Properties

| Property | Type | Description |
|----------|------|-------------|
| `audioId` | string | Unique identifier for the audio source |
| `duration` | number | Duration of the audio in seconds |
| `beats` | ChartedBeat[] | All beats with required keys assigned |
| `detectedBeatIndices` | number[] | Indices of originally detected beats |
| `downbeatConfig` | DownbeatConfig | Downbeat configuration |
| `quarterNoteInterval` | number | Quarter note interval in seconds |
| `bpm` | number | Equivalent BPM |
| `chartMetadata` | ChartMetadata | Chart metadata |

### LevelSerializer

*Location:* *[src/core/analysis/LevelSerializer.ts](../src/core/analysis/LevelSerializer.ts)*

Serializes and deserializes generated levels. Converts between engine internal format and FullBeatMapExportData format compatible with the showcase app.

*Also known as: level export, chart serialization*

**For serialization format details, see [features/BEAT_DETECTION.md#serialization-format](features/audio/BEAT_DETECTION.md#serialization-format)**

#### Class: `LevelSerializer` (static methods)

**Export Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `toExportData(level, options?)` | FullBeatMapExportData | Convert GeneratedLevel to export format |
| `toJSON(level)` | string | Serialize level to JSON string |
| `toPack(levels, options?)` | LevelPackExport | Serialize multiple difficulties into a level pack |
| `packToJSON(levels, options?)` | string | Serialize multiple difficulties into JSON string |

**Import Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `fromExportData(data)` | GeneratedLevel | Convert export format to GeneratedLevel |
| `fromJSON(json)` | GeneratedLevel | Parse JSON string to GeneratedLevel |
| `fromPack(pack)` | object | Deserialize a LevelPackExport into per-difficulty GeneratedLevels |
| `packFromJSON(json)` | object | Parse JSON string as a level pack |

**Validation:**

| Method | Returns | Description |
|--------|---------|-------------|
| `validate(data)` | FullBeatMapImportResult | Validate unknown data as export format |
| `isProcedural(data)` | boolean | Check if export data is from procedural generation |
| `isLevelPackExport(data)` | boolean | Check if data matches the LevelPackExport format |

#### Track Validation

| Function | Returns | Description |
|----------|---------|-------------|
| `validateTrackMatch(levelTrackRef, currentTrack)` | `TrackMatchResult` | Check whether the currently selected track matches the track referenced in an imported level file |

Matching strategy:
1. Compare by `trackId` (exact match)
2. Fall back to `title + artist` (case-insensitive)

Returns a `TrackMatchResult` with `matches: boolean`, `mismatchDetails: string[]`, and optionally `requiredTrack` describing which track to switch to.

#### LevelPackExport Properties

| Property | Type | Description |
|----------|------|-------------|
| `version` | 1 | Format version |
| `format` | 'level-pack' | Format identifier |
| `exportedAt` | number | Unix timestamp when exported |
| `trackReference` | TrackReference | Track reference shared across all difficulties (optional) |
| `difficulties` | object | Per-difficulty FullBeatMapExportData keyed by `natural`, `easy`, `medium`, `hard`, `custom` |

#### FullBeatMapExportData Properties

| Property | Type | Description |
|----------|------|-------------|
| `version` | 1 | Format version |
| `format` | 'full-beatmap' | Format identifier |
| `audioId` | string | Unique audio identifier |
| `duration` | number | Audio duration in seconds |
| `quarterNoteBpm` | number | BPM of quarter notes |
| `detectedBeats` | array | Detected beat timestamps |
| `mergedBeats` | array | Merged beat data |
| `subdivision` | object \| null | Subdivision data with beats |
| `chart` | object \| null | Chart style and keys |
| `trackReference` | object | Track reference for song validation on import (optional) |
| `generationSource` | string | 'procedural' or 'manual' (optional) |
| `generationMetadata` | object | Procedural generation metadata (optional) |

---

## Progression System

### SessionTracker

*Location:* *[src/core/progression/SessionTracker.ts](../src/core/progression/SessionTracker.ts)*

Manages active listening sessions and records history.

#### Class: `SessionTracker`

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `constructor(xpCalculator?: XPCalculator)` | Creates instance with optional XPCalculator |

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `startSession(trackUuid, track?, context?)` | `string` | Starts a session, returns session ID |
| `endSession(sessionId, durationOverride?, activityType?)` | `ListeningSession \| null` | Ends the session, calculates XP, returns session record |
| `getActiveSession(sessionId)` | `ActiveSession \| null` | Gets an active session without ending it |
| `getActiveSessionDuration(sessionId)` | `number \| null` | Returns current duration of active session in seconds |
| `updateSessionContext(sessionId, context)` | `boolean` | Updates environmental or gaming context for a live session |
| `getSessionHistory()` | `ListeningSession[]` | Returns all completed listening sessions |
| `getSessionsForTrack(trackUuid)` | `ListeningSession[]` | Returns sessions for a specific track |
| `getTotalListeningTime()` | `number` | Returns total listening time across all sessions in seconds |
| `getTotalXPEarned()` | `number` | Returns total XP earned across all sessions |
| `getTrackListeningTime(trackUuid)` | `number` | Returns total listening time for a specific track in seconds |
| `getTrackListenCount(trackUuid)` | `number` | Returns number of times a track has been listened to |
| `isTrackMastered(trackUuid, masteryThreshold?)` | `boolean` | Checks if track has been mastered (default threshold: 10) |
| `getSessionsInRange(startTime, endTime)` | `ListeningSession[]` | Returns sessions within a time range |
| `getAverageSessionLength()` | `number` | Returns average session duration in seconds |
| `getLongestSession()` | `ListeningSession \| null` | Returns the session with longest duration |
| `clearHistory()` | `void` | Clears all session history |
| `clearActiveSessions()` | `void` | Clears all active sessions |
| `getActiveSessionCount()` | `number` | Returns number of currently active sessions |
| `getActiveSessionIds()` | `string[]` | Returns all active session IDs |
| `getTrackXPTotal(trackUuid)` | `number` | Returns total XP earned for a specific track (used by prestige system) |
| `clearTrackSessions(trackUuid)` | `number` | Clears all sessions for a track, returns count removed (used by prestige system) |

### ISessionTracker

*Location:* *[src/core/types/ISessionTracker.ts](../src/core/types/ISessionTracker.ts)*

Interface for session tracking operations required by the prestige system. Allows consumers using different state management approaches (Zustand, Redux, etc.) to provide adapters for `CharacterUpdater.resetCharacterForPrestige()`.

| Method | Returns | Description |
|--------|---------|-------------|
| `getTrackListenCount(trackUuid)` | `number` | Get the number of listening sessions for a specific track |
| `getTrackXPTotal(trackUuid)` | `number` | Get the total XP earned for a specific track |
| `clearTrackSessions(trackUuid)` | `number` | Clear all listening sessions for a track; returns count removed |

**For usage examples (Zustand adapter, mock for testing):** See [features/XP_AND_STATS.md#isessiontracker-adapter](features/game/XP_AND_STATS.md#isessiontracker-adapter)

### ListeningSession

*Location:* *[src/core/types/Progression.ts](../src/core/types/Progression.ts)* (60-71)

Record of a single listening session.

| Property | Type | Description |
|----------|------|-------------|
| `track_uuid` | string | UUID of the track being listened to |
| `start_time` | number | Unix timestamp when session started |
| `end_time` | number | Unix timestamp when session ended |
| `duration_seconds` | number | Total session duration in seconds |
| `base_xp_earned` | number | Base XP earned before modifiers |
| `bonus_xp` | number | Bonus XP from environmental/gaming modifiers |
| `environmental_context?` | EnvironmentalContext | Environmental context during session |
| `gaming_context?` | GamingContext | Gaming context during session |
| `activity_type?` | string | Type of activity (e.g., "listening") |
| `total_xp_earned` | number | Total XP earned (base + bonus) |

---

### XPCalculator

*Location:* *[src/core/progression/XPCalculator.ts](../src/core/progression/XPCalculator.ts)*

Calculates XP based on duration, activity, environment, and gaming context.

#### Class: `XPCalculator`

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `constructor(options?: Partial<ExperienceSystem>)` | Creates instance with optional XP system configuration |

### ExperienceSystem

*Location:* *[src/core/types/Progression.ts](../src/core/types/Progression.ts)*

Configuration for XP calculation.

#### Properties

| Property | Type | Description |
|----------|------|-------------|
| `level_thresholds` | `number[]` | XP thresholds for each level (D&D 5e standard) |
| `xp_per_second` | `number` | Base rate (e.g., 1 XP per second of listening) |
| `xp_per_track_completion` | `number` | Bonus for finishing a song |
| `activity_bonuses` | `object` | Activity multipliers for XP |
| `activity_bonuses.stationary` | `number` | Multiplier for stationary activity |
| `activity_bonuses.walking` | `number` | Multiplier for walking |
| `activity_bonuses.running` | `number` | Multiplier for running |
| `activity_bonuses.driving` | `number` | Multiplier for driving |
| `activity_bonuses.night_time` | `number` | Multiplier for night time |
| `activity_bonuses.extreme_weather` | `number` | Multiplier for extreme weather |
| `activity_bonuses.high_altitude` | `number` | Multiplier for high altitude (≥2000m) |
| `activity_bonuses.rhythm_game_base` | `number` | Base multiplier when rhythm game active (default: 1.25) |
| `activity_bonuses.rhythm_game_combo` | `number` | Max additional from combo (default: 0.5) |
| `activity_bonuses.rhythm_game_groove` | `number` | Max additional from groove hotness (default: 0.5) |
| `track_mastery_threshold` | `number` | Listens required to master a track |
| `mastery_bonus_xp` | `number` | Bonus XP for mastering a track |

---

### XPCalculator Methods

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `calculateSessionXP(session, track?)` | `number` | Calculates total XP for a session with all multipliers applied |
| `calculateTotalModifier(envContext?, gamingContext?)` | `number` | Calculates combined XP modifier (1.0 to 3.0) from environmental and gaming bonuses |
| `getXPThresholdForLevel(level)` | `number` | Returns XP required for a specific level (1-20) |
| `getXPToNextLevel(currentLevel)` | `number` | Returns XP needed to advance from current level to next |
| `getLevelFromXP(totalXP)` | `number` | Determines character level from total XP |
| `isTrackMastered(listenCount)` | `boolean` | Checks if listen count meets mastery threshold |
| `getMasteryBonusXP()` | `number` | Returns bonus XP for mastering a track |
| `getConfig()` | `ExperienceSystem` | Returns current configuration |

---

### CharacterUpdater

*Location:* *[src/core/progression/CharacterUpdater.ts](../src/core/progression/CharacterUpdater.ts)*

*Also known as: Character progression, XP handler, level-up manager, character advancement*

Orchestrates applying session results to a character, handling leveling up and mastery.

**For usage examples, see [XP_AND_STATS.md](features/game/XP_AND_STATS.md)**

#### Method Reference

| Method | Description |
|--------|-------------|
| `constructor(statManager?: StatManager)` | Creates instance with optional StatManager to override auto-detected strategy |
| `addXP(character, xpAmount, source?)` | Add XP from any source (combat, quests, activities); triggers level-up system |
| `updateCharacterFromSession(character, session, track?, options?)` | Update character from listening session with XP calculation and mastery bonuses; options include `previousListenCount`, `previousXP`, `prestigeLevel` |
| `applyPendingStatIncrease(character, primaryStat, secondaryStats?)` | Apply pending stat increase with user-selected stats (manual mode only) |
| `hasPendingStatIncreases(character)` | Check if character has pending stat increases |
| `getPendingStatIncreaseCount(character)` | Get count of pending stat increases |
| `resetCharacterForPrestige(character, sessionTracker, trackUuid, audioProfile, track)` | Reset character for prestige; returns `PrestigeResult & { character: CharacterSheet }` with regenerated level 1 character (equipment preserved, prestige_level incremented) |
| `canPrestige(character, sessionTracker, trackUuid)` | Check if character can prestige for a specific track |
| `getPrestigeInfo(character, sessionTracker, trackUuid)` | Get prestige progress info for character/track combination |

#### Stat Strategy Auto-Detection

`CharacterUpdater` auto-detects stat increase strategy based on character's `gameMode`:

| Game Mode | Strategy | Behavior |
|-----------|----------|----------|
| `standard` (capped at 20) | `dnD5e` (manual) | 2-step level-up: XP adds HP/proficiency/features, stats require manual selection via `applyPendingStatIncrease()` |
| `uncapped` | `dnD5e_smart` (auto) | 1-step level-up: Everything applied automatically, intelligently boosts primary/lowest stats |

**For custom StatManager configuration and strategy options:** See [features/XP_AND_STATS.md#stat-increase-strategies](features/game/XP_AND_STATS.md#stat-increase-strategies)

#### Types

| Type | Location | Description |
|------|----------|-------------|
| `CharacterUpdateResult` | [src/core/progression/CharacterUpdater.ts](../src/core/progression/CharacterUpdater.ts) (11-20) | Result of character update with XP, level-up, and mastery data |
| `LevelUpDetail` | [src/core/types/Progression.ts](../src/core/types/Progression.ts) | Detailed breakdown of individual level-up (HP, proficiency, stats, features, spell slots) |
| `ApplyPendingStatIncreaseResult` | [src/core/types/Progression.ts](../src/core/types/Progression.ts) | Result of applying pending stat increase with stat change details |

---

### LevelUpProcessor

*Location:* *[src/core/progression/LevelUpProcessor.ts](../src/core/progression/LevelUpProcessor.ts)*

*Also known as: Level-up handler, character advancement*

Handles the mechanics of leveling up a character.

#### Method Reference

| Method | Description |
|--------|-------------|
| `processLevelUp(character, newLevel)` | Calculates level-up benefits for given level |
| `applyLevelUp(character, benefits)` | Applies calculated benefits to character sheet |
| `getXPThreshold(level, isUncapped?)` | Returns XP required for specific level (uses uncapped formula when `isUncapped: true`) |
| `calculateLevel(totalXP, isUncapped?)` | Determines character level from total XP |
| `setStatManager(statManager)` | Sets StatManager for stat increase handling |
| `processLevelUpWithoutStats(character, newLevel)` | Calculates benefits excluding stat increases (manual mode) |
| `applyAutomaticBenefitsOnly(character, benefits)` | Applies HP/proficiency/features without stat increases |
| `applyStatIncreasesOnly(character, statSelections)` | Applies stat increases to character with pending counter |
| `setUncappedConfig(config)` | Sets custom formulas for uncapped mode progression (pass empty object to reset) |
| `getUncappedConfig()` | Returns the current uncapped configuration |

#### Types

| Type | Location | Description |
|------|----------|-------------|
| `LevelUpBenefits` | [src/core/progression/LevelUpProcessor.ts](../src/core/progression/LevelUpProcessor.ts) | Benefits granted by leveling up (HP, proficiency, stats, spell slots, features) |
| `UncappedProgressionConfig` | [src/core/progression/LevelUpProcessor.ts](../src/core/progression/LevelUpProcessor.ts) | Custom formulas for uncapped mode XP thresholds and proficiency bonuses |

---

### PrestigeSystem

*Location:* *[src/core/progression/PrestigeSystem.ts](../src/core/progression/PrestigeSystem.ts)*

*Also known as: Track mastery, prestige system, mastery progression*

Handles the prestige mechanic where players reset their character after mastering a track in exchange for visual badge upgrades. Uses dual requirements (plays AND XP) to prevent "cheesing" the system.

#### Key Concepts

- **Prestige Levels:** 10 levels (0-10), where 0 = no prestige, 1-10 = Roman numerals I-X
- **Dual Requirements:** Must meet BOTH plays AND XP thresholds to master
- **Scaling:** 1.5x per prestige level for both plays and XP
- **Reset on Prestige:** Level → 1, XP → 0, stats reset, listen count → 0
- **Preserved:** Equipment only

#### Threshold Values

| Prestige | Plays Required | XP Required |
|----------|---------------|-------------|
| 0 | 10 | 1,000 |
| I | 15 | 1,500 |
| II | 23 | 2,250 |
| III | 34 | 3,375 |
| IV | 51 | 5,063 |
| V | 77 | 7,594 |
| VI | 115 | 11,391 |
| VII | 173 | 17,086 |
| VIII | 259 | 25,629 |
| IX | 389 | 38,444 |
| X (max) | 584 | 57,666 |

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `getPlaysThreshold(prestigeLevel)` | number | Plays required for mastery at given prestige level |
| `getXPThreshold(prestigeLevel)` | number | XP required for mastery at given prestige level |
| `setCustomThresholds(prestigeLevel, thresholds)` | void | Override default thresholds for a level (null = use calculated) |
| `clearCustomThresholds(prestigeLevel?)` | void | Clear custom thresholds (omit level to clear all) |
| `hasCustomThresholds(prestigeLevel)` | boolean | Check if custom thresholds exist for a level |
| `getCustomThresholds(prestigeLevel)` | CustomThresholds \| undefined | Get custom thresholds for a level |
| `isMastered(listenCount, totalXP, prestigeLevel)` | boolean | Check if track is mastered (meets BOTH thresholds) |
| `canPrestige(prestigeLevel, listenCount, totalXP)` | boolean | Check if character can prestige (mastered AND not at max) |
| `isJustMastered(prevPlays, currPlays, prevXP, currXP, prestigeLevel)` | boolean | Check if mastery was achieved this session |
| `calculateMasteryBonus(isMastered)` | number | Bonus XP for achieving mastery |
| `getPrestigeInfo(prestigeLevel, listenCount, totalXP)` | PrestigeInfo | Complete prestige info for UI display |
| `toRomanNumeral(level)` | string | Convert level to Roman numeral (empty for 0) |
| `getNextPrestigeLevel(currentLevel)` | PrestigeLevel \| null | Get next level or null if at max |
| `createSuccessResult(previousLevel, newLevel)` | PrestigeResult | Create success result object |
| `createFailureResult(reason, currentLevel)` | PrestigeResult | Create failure result object |
| `getAllThresholds()` | Array | Get all threshold values for display/debugging |

#### Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `PRESTIGE_ROMAN_NUMERALS` | Record | Roman numeral mapping for levels 0-10 |
| `MAX_PRESTIGE_LEVEL` | 10 | Maximum prestige level achievable |
| `BASE_PLAYS_THRESHOLD` | 10 | Base plays required at prestige 0 |
| `BASE_XP_THRESHOLD` | 1000 | Base XP required at prestige 0 |
| `PRESTIGE_SCALING_FACTOR` | 1.5 | Multiplier per prestige level |

#### Types

| Type | Location | Description |
|------|----------|-------------|
| `PrestigeLevel` | [src/core/types/Prestige.ts](../src/core/types/Prestige.ts) | Union type: 0 \| 1 \| 2 \| 3 \| 4 \| 5 \| 6 \| 7 \| 8 \| 9 \| 10 |
| `PrestigeInfo` | [src/core/types/Prestige.ts](../src/core/types/Prestige.ts) | Complete prestige info with progress, thresholds, and status |
| `PrestigeResult` | [src/core/types/Prestige.ts](../src/core/types/Prestige.ts) | Result of prestige operation with success/failure info |
| `CustomThresholds` | [src/core/types/Prestige.ts](../src/core/types/Prestige.ts) | Custom threshold overrides (playsThreshold, xpThreshold) |

#### Helper Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `isPrestigeLevel(value)` | boolean | Type guard for valid PrestigeLevel |
| `toPrestigeLevel(value)` | PrestigeLevel | Convert number to PrestigeLevel (clamped 0-10) |

---

### RhythmXPCalculator

*Location:* *[src/core/progression/RhythmXPCalculator.ts](../src/core/progression/RhythmXPCalculator.ts)*

*Also known as: Rhythm game XP, beat game XP, music game XP calculator*

Calculates XP rewards for rhythm game button presses. Separates "score points" (for display/leaderboards) from "character XP" (for progression) via the `xpRatio` parameter.

The system supports two parallel XP systems:
1. **Per-button-press XP** (this class) - rewards timing accuracy, combos, groove
2. **Listening session XP boost** (XPCalculator) - boosts background listening XP while playing

**For usage examples, see [XP_AND_STATS.md](features/game/XP_AND_STATS.md#rhythm-game-xp)**

#### Constructor

| Constructor | Description |
|-------------|-------------|
| `constructor(config?: Partial<RhythmXPConfig>)` | Creates instance with optional configuration to override defaults |

#### Usage Modes

The calculator supports two modes:

1. **Stateless**: Call `calculateButtonPressXP()` directly, frontend tracks combo/session
2. **Stateful**: Use `startSession()`, `recordHit()`, `getSessionTotals()`, `endSession()`

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `calculateButtonPressXP(accuracy, options?)` | `RhythmXPResult` | Calculate XP for a single button press with optional combo and groove |
| `calculateComboEndBonus(comboLength)` | `ComboEndBonusResult` | Calculate bonus when a combo breaks (miss or wrongKey) |
| `calculateGrooveEndBonus(stats)` | `GrooveEndBonusResult` | Calculate bonus when a groove ends (hotness drops to 0 or session ends) |
| `getBaseXP(accuracy)` | `number` | Get base score points for an accuracy level |
| `getComboMultiplier(comboLength)` | `number` | Calculate combo multiplier from combo length (capped at `combo.cap`) |
| `startSession()` | `void` | Start a new session, resetting all totals |
| `recordHit(accuracy, options?)` | `RhythmXPResult` | Record a hit AND update session totals (stateful convenience) |
| `getSessionTotals()` | `RhythmSessionTotals \| null` | Get current session statistics snapshot |
| `endSession()` | `RhythmSessionTotals \| null` | End session and get final totals |
| `getConfig()` | `RhythmXPConfig` | Get current configuration |
| `updateConfig(config)` | `void` | Merge partial config with current configuration |

#### Configuration Types

| Type | Location | Description |
|------|----------|-------------|
| `RhythmXPConfig` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Complete rhythm XP configuration (baseXP, xpRatio, combo, groove, maxMultiplier) |
| `RhythmBaseXPConfig` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Base XP values for each accuracy level (perfect, great, good, ok, miss, wrongKey) |
| `RhythmComboConfig` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Combo multiplier configuration (enabled, cap, formula, endBonus) |
| `RhythmGrooveConfig` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Groove XP configuration (perHitMultiplier, perHitScale, endBonus) |
| `ComboEndBonusConfig` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Combo end bonus configuration (enabled, formula) |
| `GrooveEndBonusConfig` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Groove end bonus configuration (enabled, weights) |

#### Result Types

| Type | Location | Description |
|------|----------|-------------|
| `RhythmXPResult` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Result of calculating XP for a button press (scorePoints, baseXP, multipliers, finalScore, finalXP) |
| `ComboEndBonusResult` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Result of combo end bonus (comboLength, bonusScore, bonusXP) |
| `GrooveEndBonusResult` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Result of groove end bonus (bonusScore, bonusXP) |
| `GrooveEndStats` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Input stats for groove end bonus (maxStreak, avgHotness, duration, totalHits) |
| `GrooveStats` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Full groove statistics from GrooveAnalyzer |
| `RhythmSessionTotals` | [src/core/types/RhythmXP.ts](../src/core/types/RhythmXP.ts) | Cumulative session statistics (totalScore, totalXP, maxCombo, accuracyDistribution, accuracyPercentage, duration) |

#### Constants

| Constant | Value | Description |
|----------|-------|-------------|
| `DEFAULT_RHYTHM_XP_CONFIG` | Object | Default configuration tuned for D&D 5e progression |

#### Helper Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `mergeRhythmXPConfig(userConfig?)` | `RhythmXPConfig` | Merge user config with defaults |
| `shouldAccuracyBreakCombo(accuracy, okBreaksCombo?)` | `boolean` | Check if accuracy should break combo streak. Returns `true` for 'miss' and 'wrongKey', always. For 'ok', returns `true` by default (configurable). Perfect/great/good never break combo. |

**For configuration details, session tracking, and stateless usage examples:** See [features/XP_AND_STATS.md#rhythm-game-xp](features/game/XP_AND_STATS.md#rhythm-game-xp)

---

## Stat Increase System

*Also known as: Stat boosts, ability score increases, stat progression, attribute increases*

*Location:* *[src/core/progression/stat/StatManager.ts](../src/core/progression/stat/StatManager.ts)*

Manages D&D 5e-style stat increases for character progression with flexible strategies for level-ups, items, and custom formulas.

### StatManager

**Constructor:** `new StatManager(config?: Partial<StatIncreaseConfig>)`

**Method Reference:**

| Method | Returns | Description |
|--------|---------|-------------|
| `increaseStats(character, increases, source)` | `StatIncreaseResult` | Manually increase stats (potions, items, events); enforces stat cap and recalculates modifiers |
| `decreaseStats(character, decreases, source)` | `StatIncreaseResult` | Decrease stats (curses, poison); uses same logic as increase but with negative amounts |
| `setStat(character, ability, value, source)` | `StatIncreaseResult` | Set a stat to an absolute value; useful for setting specific values or resetting stats |
| `processLevelUp(character, newLevel, options?)` | `StatIncreaseResult \| null` | Process stat increases for level up; returns null if level doesn't grant increases |
| `canIncrease(character, ability, amount)` | `boolean` | Check if ability can be increased by amount; returns false if stat would exceed cap |
| `getStatCap(character, ability)` | `number` | Get stat cap for ability (reads gameMode from character) |
| `getConfig()` | `Readonly<Required<StatIncreaseConfig>>` | Get current configuration with all defaults applied |
| `validateDnD5eStatSelection(character, selections, increaseAmount?)` | `{ valid: true } \| StatSelectionValidationError` | Validate stat selection follows D&D 5e rules (+2 to one OR +1 to two) |
| `updateConfig(config)` | `void` | Update configuration mid-game; change strategies, stat cap, or increase levels |

**Types:**

| Type | Location | Description |
|------|----------|-------------|
| `StatIncreaseConfig` | [src/core/types/Progression.ts](../src/core/types/Progression.ts) | Configuration with maxStatCap, strategy, autoApply, statIncreaseLevels |
| `StatIncreaseResult` | [src/core/types/Progression.ts](../src/core/types/Progression.ts) | Result with updated character, increases array, capped array, source, timestamp |
| `StatSelectionValidationError` | [src/core/types/Progression.ts](../src/core/types/Progression.ts) | Validation error with reason (invalid_ability, invalid_amount, exceeds_cap, wrong_pattern, duplicate_ability) |

For complete stat increase examples (manual selection, auto-selection, custom formulas, potions/curses), see [XP_AND_STATS.md](features/game/XP_AND_STATS.md#stat-increase-strategies).

### Built-in Strategies

| Strategy Name | Type | Description | Use Case |
|---------------|------|-------------|----------|
| `DnD5eStandardStrategy` | Built-in | **DEFAULT** - Standard D&D 5e rules. Grants +2 to one ability OR +1 to two abilities. **Requires manual selection** via `forcedAbilities` option or throws an error. | Traditional D&D 5e gameplay where players choose stat increases |
| `DnD5eSmartStrategy` | Built-in | Intelligent auto-selection. Boosts class's primary ability if below 16, otherwise boosts lowest stat. Can grant +2 to one or +1 to two based on what's most beneficial. | Auto-leveling without manual input while maintaining optimal builds |
| `BalancedStrategy` | Built-in | Always grants +1 to two lowest stats (never grants +2 to one). Ensures balanced character development. | Games that want well-rounded characters without min-maxing |
| `PrimaryOnlyStrategy` | Built-in | Always boosts the class's primary ability score. Grants +2 to one ability only. | Simple progression that reinforces class identity |
| `RandomStrategy` | Built-in | Random stat selection. Can grant +2 to one or +1 to two at random. | Unpredictable, roguelike-style gameplay |
| `ManualStrategy` | Built-in | Always defers to manual stat selection via `applyPendingStatIncrease()`. Returns empty array to signal manual input required. Never auto-applies stats. | Pure manual mode where user must confirm each stat increase via UI |
| **Custom Functions** | Function | Provide your own `(character, amount, options) => Array<{ability, amount}>` function | Game-specific formulas (e.g., "tank build", " DPS build", etc.) |

### Strategy Types

**Type:** `StatIncreaseStrategyType`

*Location:* *[src/core/types/Progression.ts](../src/core/types/Progression.ts)*

| Strategy Value | Description |
|----------------|-------------|
| `dnD5e` | Manual selection (D&D 5e standard) - requires player choice via `forcedAbilities` |
| `dnD5e_smart` | Intelligent auto-selection - boosts class primary if below 16, otherwise lowest stat |
| `balanced` | +1 to two lowest stats - ensures balanced character development |
| `primary_only` | Always boosts class primary ability score (+2 to one ability) |
| `random` | Random stat selection - can grant +2 to one or +1 to two at random |
| `manual` | Always defers to manual stat selection via `applyPendingStatIncrease()` |

---

## Game Mode Configuration

The engine supports two game modes for character progression:

### Standard Mode (Default)
- D&D 5e rules
- Stats capped at 20
- Stat increases at levels 4, 8, 12, 16, 19
- Maximum level: 20

### Uncapped Mode
- No stat limits (can exceed 20)
- Stat increases EVERY level (2-∞)
- Maximum level: unlimited
- Custom XP scaling formulas available

The `gameMode` is stored on the character and automatically used during level-ups.

**For usage examples and progression configuration:** See [features/XP_AND_STATS.md#game-mode-selection](features/game/XP_AND_STATS.md#game-mode-selection)

---

## Configuration

**Locations:**
- Sensor Config: `src/core/config/sensorConfig.ts`
- Progression Config: `src/core/config/progressionConfig.ts`

The engine provides centralized configuration options for sensors and progression systems. These configurations allow you to customize behavior such as cache TTLs, retry logic, XP modifiers, and level-up settings.

### Sensor Configuration

*Also known as: Sensor settings, environment configuration, runtime configuration*

*Location:* *[src/core/config/sensorConfig.ts](../src/core/config/sensorConfig.ts)*

Centralized configuration for sensors, XP modifiers, and retry logic.

#### Configuration Types

| Type | Description |
|------|-------------|
| `SensorConfig` | Complete sensor configuration (geolocation, weather, gaming, xpModifier, retry) |
| `GeolocationSensorConfig` | GPS sensor settings (cacheTTL, useLocalStorage, enableHighAccuracy, timeout) |
| `WeatherSensorConfig` | Weather API settings (apiKey, cacheTTL, forecastCacheTTL, useLocalStorage) |
| `GamingSensorConfig` | Steam settings (steam, metadataCacheExpiry, maxBackoffMs, xpModifier) |
| `XPModifierConfig` | XP multiplier settings (maxModifier, gaming bonuses, environmental bonuses) |
| `RetryConfig` | Retry policy (enabled, maxRetries, delays, backoffMultiplier) |

#### Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `loadConfigFromEnv()` | `Partial<SensorConfig>` | Loads configuration from environment variables |
| `mergeConfig(userConfig?)` | `Required<SensorConfig>` | Merges user config with environment config and defaults |

#### Constants

| Constant | Type | Description |
|----------|------|-------------|
| `DEFAULT_SENSOR_CONFIG` | `Required<SensorConfig>` | Default configuration values for all sensors |

#### Environment Variables

| Variable | Purpose |
|----------|---------|
| `WEATHER_API_KEY` | OpenWeatherMap API key for weather-based XP modifiers |
| `STEAM_API_KEY` | Steam Web API key for gaming-based XP modifiers |
| `STEAM_USER_ID` | 64-bit Steam ID for game detection |
| `XP_MAX_MODIFIER` | Maximum XP multiplier cap (default: 3.0) |

**For complete environment variable documentation and examples, see [.env.example](../.env.example).**

### Progression Configuration

*Also known as: XP settings, level-up configuration, progression rules*

*Location:* *[src/core/config/progressionConfig.ts](../src/core/config/progressionConfig.ts)*

Configuration for XP thresholds, stat increases, and level-up behavior.

#### Types

| Type | Description |
|------|-------------|
| `ProgressionConfig` | Complete progression configuration (xp, statIncrease, levelUp) |
| `StatIncreaseConfig` | Stat increase strategy and configuration |

#### Functions

| Function | Returns | Description |
|----------|---------|-------------|
| `mergeProgressionConfig(userConfig?)` | `Required<ProgressionConfig>` | Merges user configuration with defaults |

#### Constants

| Constant | Type | Description |
|----------|------|-------------|
| `DEFAULT_PROGRESSION_CONFIG` | `Required<ProgressionConfig>` | Default D&D 5e progression values |

---

## Environmental Sensors
*Also known as: IRL sensors, real-world sensors, environmental context, GPS/weather integration*

*Location:* *[src/core/sensors/EnvironmentalSensors.ts](../src/core/sensors/EnvironmentalSensors.ts)*

**For usage examples, see [features/IRL_SENSORS.md](features/game/IRL_SENSORS.md)**

Integrates real-world data (GPS, Weather, Motion, Light) to influence XP generation.

### EnvironmentalSensors

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `requestPermissions()` | `types: SensorType[]` | `Promise<SensorPermission[]>` | Requests browser permissions for sensors |
| `startMonitoring()` | `callback?: (context) => void` | `void` | Starts listening to sensor streams |
| `stopMonitoring()` | - | `void` | Stops all sensor monitoring |
| `updateSnapshot()` | - | `Promise<EnvironmentalContext>` | Fetches current pull-based data (geo, weather) |
| `calculateXPModifier()` | - | `number` | Returns XP multiplier (1.0x - 3.0x) based on context |
| `calculateXPModifierWithForecast()` | `forecastHours?: number` | `Promise<number>` | Calculates XP modifier including weather forecast |
| `calculateXPModifierWithSevereWeather()` | - | `Promise<{ modifier, severeWeatherAlert, safetyWarning }>` | Calculates XP modifier with severe weather detection |
| `detectSevereWeather()` | - | `SevereWeatherAlert \| null` | Detects severe weather from current conditions |
| `getSevereWeatherWarning()` | - | `string \| null` | Returns safety warning for current severe weather |
| `getSensorStatus()` | `sensorType: SensorType` | `SensorStatus \| null` | Returns current health status of a sensor |
| `getAllSensorStatuses()` | - | `SensorStatus[]` | Returns status of all sensors |
| `getFailureLog()` | `sensorType?: SensorType, limit?: number` | `SensorFailureLog[]` | Returns failure log entries, optionally filtered |
| `getLastKnownGood()` | `sensorType: SensorType` | `any` | Returns last known good value for a sensor |
| `clearFailureLog()` | - | `void` | Clears failure log entries |
| `updateRetryConfig()` | `config: Partial<SensorRetryConfig>` | `void` | Updates retry configuration |
| `onSensorRecovery()` | `callback: (notification) => void` | `() => void` | Registers sensor recovery callback, returns unsubscribe |
| `getPermissions()` | - | `SensorPermission[]` | Returns current permission states |
| `checkAvailability()` | `type: SensorType` | `boolean` | Checks if a sensor type is available in the current environment |
| `getCurrentActivity()` | - | `'stationary' \| 'walking' \| 'running' \| 'driving' \| 'unknown'` | Returns current activity type from motion sensor |
| `getDiagnostics()` | - | `{ timestamp, diagnosticMode, sensors, cache, performance, recentFailures, permissions, context }` | Returns comprehensive diagnostic information |
| `enableDiagnosticMode()` | - | `void` | Enables diagnostic logging mode |
| `disableDiagnosticMode()` | - | `void` | Disables diagnostic logging mode |
| `printDashboard()` | `config?: DashboardConfig` | `void` | Prints formatted sensor dashboard to console |

### Environmental Helper Classes

#### Helper: `GeolocationProvider`

*Location:* *[src/core/sensors/GeolocationProvider.ts](../src/core/sensors/GeolocationProvider.ts)*

Handles GPS data and biome detection with caching support.

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `constructor(cacheTTLMinutes?, useLocalStorage?)` | Creates with optional cache TTL and localStorage flag |
| `constructor(config: GeolocationSensorConfig)` | Creates with full sensor configuration |

**Methods:**

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `getCurrentPosition()` | `forceRefresh?: boolean` | `Promise<GeolocationData \| null>` | Gets current position, using cache unless force refresh |
| `getBiome()` | `latitude: number, longitude: number, altitude?: number \| null` | `string` | Calculates biome type from coordinates (e.g., 'forest', 'desert', 'mountain_coastal') |
| `getCachedPosition()` | - | `GeolocationData \| null` | Returns cached position without checking TTL |
| `getCacheAge()` | - | `number \| null` | Returns age of cached position in milliseconds |
| `isCacheExpired()` | - | `boolean` | Returns true if cache is expired or doesn't exist |
| `invalidateCache()` | - | `void` | Clears all cached geolocation data |
| `getCacheStats()` | - | `{ hits: number, misses: number }` | Returns cache statistics |
| `resetCacheStats()` | - | `void` | Resets cache statistics to zero |

**Biome Types:** `plains`, `forest`, `jungle`, `savanna`, `desert`, `tundra`, `taiga`, `mountain`, `swamp`, `valley`, `urban`, `coastal_urban`, `coastal_desert` (with optional `_coastal` suffix)

#### Helper: `MotionDetector`

*Location:* *[src/core/sensors/MotionDetector.ts](../src/core/sensors/MotionDetector.ts)*

Handles accelerometer and gyroscope data for activity detection.

**Methods:**

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `startMonitoring()` | `callback: (data: MotionData) => void` | `void` | Starts listening for device motion events |
| `stopMonitoring()` | - | `void` | Stops listening for motion events |
| `getLastMotion()` | - | `MotionData \| null` | Returns the last recorded motion data |
| `detectActivity()` | `data: MotionData` | `'stationary' \| 'walking' \| 'running' \| 'driving' \| 'unknown'` | Detects activity type based on motion intensity |

#### Helper: `WeatherAPIClient`

*Location:* *[src/core/sensors/WeatherAPIClient.ts](../src/core/sensors/WeatherAPIClient.ts)*

Fetches weather data and forecasts from OpenWeatherMap API.

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `constructor(apiKey?, cacheTTLMinutes?, useLocalStorage?)` | Creates with optional API key, cache TTL, and localStorage flag |
| `constructor(config: WeatherSensorConfig)` | Creates with full sensor configuration |

**Methods:**

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `getWeather()` | `latitude: number, longitude: number` | `Promise<WeatherData \| null>` | Fetches current weather for coordinates |
| `getForecast()` | `latitude: number, longitude: number, hours?: number` | `Promise<ForecastData[] \| null>` | Fetches weather forecast (max 120 hours) |
| `getUpcomingWeather()` | `latitude: number, longitude: number, hours?: number` | `Promise<UpcomingWeatherInfo \| null>` | Gets upcoming weather changes for XP modifier calculation |
| `detectSevereWeather()` | `weather: WeatherData \| ForecastData` | `SevereWeatherAlert \| null` | Detects severe weather (blizzard, hurricane, tornado) |
| `getSafetyWarning()` | `alert: SevereWeatherAlert` | `string` | Returns safety warning message for severe weather alert |
| `invalidateCache()` | - | `void` | Clears all cached weather data |
| `invalidateLocation()` | `latitude: number, longitude: number` | `void` | Clears cache for a specific location |
| `invalidateForecastCache()` | - | `void` | Clears all forecast cache |
| `invalidateForecastLocation()` | `latitude: number, longitude: number` | `void` | Clears forecast cache for a specific location |
| `getCacheStats()` | - | `{ hits: number, misses: number }` | Returns cache statistics |
| `resetCacheStats()` | - | `void` | Resets cache statistics to zero |
| `getCacheSize()` | - | `number` | Returns number of cached entries |
| `clearExpiredEntries()` | - | `number` | Clears expired cache entries, returns count cleared |
| `clearExpiredForecastEntries()` | - | `number` | Clears expired forecast entries, returns count cleared |
| `getWeatherApiMetrics()` | - | `PerformanceMetrics` | Returns performance metrics for weather API calls |
| `getWeatherApiStatistics()` | - | `PerformanceStatistics & { p95: number, p99: number }` | Returns calculated statistics including percentiles |
| `getForecastApiMetrics()` | - | `PerformanceMetrics` | Returns performance metrics for forecast API calls |
| `getForecastApiStatistics()` | - | `PerformanceStatistics & { p95: number, p99: number }` | Returns calculated statistics for forecast API |
| `resetPerformanceMetrics()` | - | `void` | Resets all performance metrics |
| `getSolarInfo()` | `latitude: number, longitude: number, date?: Date` | `SolarInfo` | Gets solar info (sunrise, sunset, day stage) - **works without API key** |

**Severe Weather Types:** `Blizzard`, `Hurricane`, `Typhoon`, `Tornado`, `None`

##### Solar Information (`getSolarInfo`)

*[src/core/sensors/WeatherAPIClient.ts](../src/core/sensors/WeatherAPIClient.ts)*

Astronomical calculations for sunrise, sunset, and day stage. **Works without an API key** using pure astronomical math (NOAA algorithm).

**Returns: `SolarInfo`**

| Property | Type | Description |
|----------|------|-------------|
| `stage` | `DayStage` | Current day stage |
| `sunrise` | `Date` | Sunrise time (UTC) |
| `sunset` | `Date` | Sunset time (UTC) |
| `solarNoon` | `Date` | Solar noon time (UTC) |
| `sunAltitude` | `number` | Sun altitude in degrees |
| `sunAzimuth` | `number` | Sun azimuth (0-360, North=0) |
| `dayLengthHours` | `number` | Day length in hours |

**Day Stages:**

| Stage | Description |
|-------|-------------|
| `night` | Before civil dawn or after civil dusk |
| `dawn` | Between civil dawn and sunrise (~30 min) |
| `day` | Between sunrise and sunset |
| `dusk` | Between sunset and civil dusk (~30 min) |

*For usage examples, see [IRL_SENSORS.md](features/game/IRL_SENSORS.md#solar-information-no-api-key-required).*

---

## Gaming Integration
*Also known as: Gaming sensors, platform detection, game activity monitoring, Steam integration*

*Location:* *[src/core/sensors/GamingPlatformSensors.ts](../src/core/sensors/GamingPlatformSensors.ts)*

Monitors Steam activity to award gaming bonuses.

### GamingPlatformSensors

| Method | Description |
|--------|-------------|
| `constructor(config?: { steam? })` | Initializes with optional Steam API key/ID |
| `authenticate(steamUserId?)` | Authenticates with Steam (by ID) |
| `startMonitoring(callback?)` | Starts polling for gaming activity with optional context callback |
| `stopMonitoring()` | Stops monitoring gaming activity |
| `isPlayingGame(gameName)` | Checks if currently playing a specific game (case-insensitive) |
| `calculateGamingBonus()` | Calculates gaming XP bonus multiplier (1.0 to 1.75, configurable) |
| `getContext()` | Returns current `GamingContext` snapshot |
| `recordGameSession(name, durationMinutes)` | Records a game session in gaming history |
| `getDiagnostics()` | Returns comprehensive diagnostic report (Steam, cache, performance) |
| `printDashboard(config?)` | Prints formatted gaming sensor dashboard to console |

### SteamAPIClient
*Location:* *[src/core/sensors/SteamAPIClient.ts](../src/core/sensors/SteamAPIClient.ts)*

| Method | Description |
|--------|-------------|
| `getCurrentGame(steamUserId)` | Fetches currently played game (name, appId, sessionDuration) |
| `getGameMetadata(gameName)` | Fetches genre tags and description for gaming bonuses |
| `getGameSchema(appId)` | Fetches game schema/stats from Steam |
| `getCurrentGameApiStatistics()` | Returns performance metrics (avg, min, max, success rate, p95, p99) |
| `getMetadataApiStatistics()` | Returns metadata API performance metrics |
| `resetPerformanceMetrics()` | Resets all performance tracking counters |

---

## Combat System

*Also known as: D&D 5e combat, turn-based combat, battle system, encounter system*

**For usage examples, see [COMBAT_SYSTEM.md](features/game/COMBAT_SYSTEM.md)**

### CombatEngine

*Location:* *[src/core/combat/CombatEngine.ts](../src/core/combat/CombatEngine.ts)*

D&D 5e turn-based combat engine with initiative, attacks, spell casting, and damage mechanics.

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `new CombatEngine(config?: CombatConfig)` | Initialize combat engine with optional configuration (useEnvironment, useMusic, tacticalMode, maxTurnsBeforeDraw, allowFleeing, seed, treasure, hitMode) |

**Methods:**

| Method | Description |
|--------|-------------|
| `startCombat(players, enemies, environment?)` | Rolls initiative and creates combat session |
| `getCurrentCombatant(combat)` | Returns current active combatant |
| `executeAttack(combat, attacker, target, attack)` | Resolves attack roll vs AC and applies damage (requires pre-built Attack object) |
| `executeWeaponAttack(combat, attacker, target, weaponName?)` | Auto-builds Attack from equipped weapon(s) and executes; uses first weapon or specific weapon if named; throws error if no weapon equipped |
| `executeCastSpell(combat, caster, spell, targets)` | Executes spell casting action |
| `executeDodge(combat, combatant)` | Executes dodge action (AC +2 until next turn) |
| `executeDash(combat, combatant)` | Executes dash action (double movement speed) |
| `executeDisengage(combat, combatant)` | Executes disengage action (no opportunity attacks) |
| `executeFlee(combat, combatant)` | Removes combatant from combat (requires `allowFleeing: true`) |
| `canFlee()` | Returns true if fleeing is allowed by config |
| `nextTurn(combat)` | Advances turn order and resets action trackers |
| `getCombatResult(combat)` | Returns winner and rewards if combat over (null if active) |
| `getCombatSummary(combat)` | Returns formatted combat summary string |
| `applyDamage(combatant, damage)` | Applies damage accounting for temp HP |
| `healCombatant(combatant, healing)` | Heals combatant |
| `applyTemporaryHP(combatant, tempHP)` | Applies temporary hit points |
| `getLivingCombatants(combat)` | Returns all non-defeated combatants |
| `getDefeatedCombatants(combat)` | Returns all defeated combatants |
| `applyStatusEffect(combatant, effect)` | Applies a status effect to a combatant with stacking rules: same-name effects refresh duration (take max) and merge damage/mechanicalEffects; concentration effects drop previous concentration; returns the active effect on the combatant |
| `removeExpiredStatusEffects(combatant)` | Removes all effects with `duration <= 0`; clears `concentratingOn` if the concentrated effect expired; returns array of removed effects for logging |
| `executeLegendaryAction(combat, bossCombatant, action, target?)` | Validates action belongs to boss, spends action points from budget (3/round), resolves damage from dice formula, records in combat history; throws if no legendary config, unknown action, or insufficient points |
| `useLegendaryResistance(combat, bossCombatant)` | Auto-succeeds a saving throw by spending one legendary resistance (per-day resource); returns `true` if resistance was available and used, `false` if none remain |
| `checkConcentration(combat, combatant, damage)` | Makes CON save (DC = 10 or half damage, whichever is higher) when a concentrating combatant takes damage; breaks concentration on failure and logs to history; returns `true` if concentration was broken |
| `dropConcentration(combatant, reason?)` | Manually drops a combatant's concentration, removing the concentrated effect from statusEffects; clears `concentratingOn` tracking; returns the dropped `StatusEffect` or `undefined` |
| `validateSpellSlots(character)` | Validates `character.spells.spell_slots` for data issues (negative totals, used > total, invalid level keys, non-numeric values); returns array of `SpellSlotValidationIssue` objects with severity ('error'/'warn') |
| `validateCombatantSpellSlots(combatant)` | Verifies combatant's initialized spell slots match expected remaining slots from source character; returns array of `SpellSlotValidationIssue` objects |

### InitiativeRoller

*Also known as: Turn order manager, initiative tracker*

*Location:* *[src/core/combat/InitiativeRoller.ts](../src/core/combat/InitiativeRoller.ts)*

> **Note:** Instance class - create with `new InitiativeRoller()`

Manages D&D 5e initiative system (rolling, sorting, turn progression).

| Method | Description |
|--------|-------------|
| `rollInitiativeForCombatant(combatant)` | Rolls d20 + DEX, updates combatant in-place, returns InitiativeResult |
| `rollInitiativeForAll(combatants)` | Rolls for all, sorts descending (DEX as tiebreaker), returns results and sorted array |
| `getNextCombatant(combatants, currentIndex)` | Gets next combatant in order, wraps around, returns isNewRound flag |
| `getInitiativeOrder(combatants)` | Returns formatted strings showing position, name, initiative, DEX |
| `rerollInitiativeForCombatant(combatant)` | Re-rolls for specific combatant (when DEX modifier changes) |
| `delayTurn(combatants, combatantId)` | Moves combatant one position later (Ready action) |
| `resortByInitiative(combatants)` | Resorts by current values (mid-combat joins or changes) |

### DiceRoller

*Also known as: Dice system, RNG, random number generator, d20 roller*

*Location:* *[src/core/combat/DiceRoller.ts](../src/core/combat/DiceRoller.ts)*

> **Note:** Static class - call methods directly without instantiation: `DiceRoller.rollD20()`

Utility class for D&D-style dice rolling mechanics.

**Basic Dice:**

| Method | Description |
|--------|-------------|
| `rollDie(sides)` | Roll single die (4, 6, 8, 10, 12, 20, 100) |
| `rollD20()` | Roll d20 for attacks, checks, saves |
| `rollMultipleDice(count, sides)` | Roll multiple dice, return array |
| `rollPercentile()` | Roll d100 |

**Formula Parsing:**

| Method | Description |
|--------|-------------|
| `parseDiceFormula(formula)` | Parse and roll "2d6+3", returns parsed data and results |

**Advantage/Disadvantage:**

| Method | Description |
|--------|-------------|
| `rollWithAdvantage()` | Roll twice, take higher |
| `rollWithDisadvantage()` | Roll twice, take lower |

**Combat:**

| Method | Description |
|--------|-------------|
| `rollInitiative(dexModifier)` | Roll d20 + DEX modifier |
| `calculateDamage(formula, modifier, isCritical?)` | Calculate damage with optional modifier (doubles dice on crit) |
| `doubleDamage(rolls)` | Double dice array for critical hit |

**Saving Throws & Ability Checks:**

| Method | Description |
|--------|-------------|
| `rollSavingThrow(abilityModifier, proficiencyBonus?)` | Roll d20 + ability + proficiency |
| `rollAbilityCheck(abilityModifier, proficiencyBonus?)` | Roll d20 + ability + proficiency |

**Critical Hit Detection:**

| Method | Description |
|--------|-------------|
| `isCriticalHit(d20Roll)` | Returns true if natural 20 |
| `isCriticalMiss(d20Roll)` | Returns true if natural 1 |

**Seeded RNG:**

| Method | Description |
|--------|-------------|
| `seededRoll(seed)` | Deterministic d20 for reproducibility (LCG algorithm) |

### AttackResolver

*Also known as: Attack handler, melee/ranged attacks, to-hit calculator*

*Location:* *[src/core/combat/AttackResolver.ts](../src/core/combat/AttackResolver.ts)*

> **Note:** Instance class - create with `new AttackResolver(diceRoller?, hitMode?)`

Handles melee and ranged attack resolution (d20 + attack bonus vs target AC). Supports two hit resolution modes:

- **`'dnd'`** (classic): totalRoll >= AC to hit. Natural 1 always misses, natural 20 always crits.
- **`'scaled'`** (default): AC reduces damage instead of determining hit/miss. Only natural 1 misses. For each point the total roll falls below AC, damage is reduced by 10% (minimum 1 damage). Natural 20 always crits at full damage.

The `damageScale` field on `AttackRoll` indicates the multiplier applied (1.0 = full damage, <1.0 = scaled down). Only present in `'scaled'` mode.

| Method | Returns | Description |
|--------|---------|-------------|
| `resolveAttack(attacker, target, attack)` | `AttackResult` | Resolves complete attack (roll vs AC, damage if hit) |
| `isInRange(attacker, target, attack)` | `boolean` | Checks if attack is within range (melee: 5ft, ranged: attack.range) |
| `calculateAttackBonus(character, attackName, abilityModifier, isProficient)` | `number` | Calculates attack bonus (ability + proficiency if proficient) |
| `attackWithAdvantage(attacker, target, attack)` | `AttackResult` | Resolves attack with advantage (roll twice, take higher) |
| `attackWithDisadvantage(attacker, target, attack)` | `AttackResult` | Resolves attack with disadvantage (roll twice, take lower) |
| `simulateAttacks(attacker, target, attack, iterations?, diceRoller?, hitMode?)` | `AttackSimulationResult` | **Static.** Simulates N attack rolls using the full resolution pipeline; returns hit/crit/miss rates, average/max damage, and damage distribution |
| `computeScaledDamage(level, str, targetAC, damageDice, isCritical)` | `number` | **Static.** Core scaled-mode damage formula: `max(1, floor(level * 2 + (STR - AC) * 0.3)) + weaponBonus`. Crits multiply level base by 1.5x. Always uses STR. |
| `computeDamageScale(totalRoll, targetAC)` | `number` | **Static.** Damage multiplier for below-AC rolls in scaled mode: 1.0 if >= AC, else `max(0.10, 1 - deficit * 0.10)`. |
| `computeAttackBonus(abilityScores, weaponProperties, proficiency)` | `number` | **Static.** DEX for ranged/finesse weapons, STR otherwise. Shared by `CombatEngine.buildWeaponAttack` and estimation methods. |
| `formatWeaponDamage(dice, damageType, damageDisplay)` | `string` | **Static.** Formats weapon damage for display: scaled mode shows flat bonus (e.g. "+2 piercing"), dnd mode shows dice string (e.g. "1d8 piercing"). |
| `estimateDamagePerHit(opts)` | `number` | **Static.** Estimates average damage per hit for a given hitMode. Mirrors actual combat formulas so pre-simulation estimates match simulator output. |
| `estimateDPR(opts)` | `number` | **Static.** Estimates damage per round including hit rate. Iterates all 20 d20 outcomes to match actual combat mechanics exactly. Note: this estimates per-attack damage rate; CombatMetricsTracker uses the same per-turn denominator. |

### SpellCaster

*Also known as: Spell system, magic casting, spell slot manager*

*Location:* *[src/core/combat/SpellCaster.ts](../src/core/combat/SpellCaster.ts)*

> **Note:** Instance class - create with `new SpellCaster()`

Handles spell casting mechanics (spell slots, saving throws, spell damage).

| Method | Returns | Description |
|--------|---------|-------------|
| `castSpell(caster, spell, targets)` | `SpellCastResult` | Casts spell with slot consumption, attack rolls, and saving throws |
| `hasSpellSlot(caster, spellLevel)` | `boolean` | Checks if caster has slot of given level available |
| `consumeSpellSlot(caster, spellLevel)` | `void` | Consumes a spell slot |
| `restoreSpellSlots(caster)` | `void` | Restores all slots to maximum (after long rest) |
| `calculateSaveDC(caster, ability)` | `number` | Calculates spell save DC (8 + ability + proficiency) |
| `makeSavingThrow(target, saveAbility, saveDC)` | `boolean` | Makes saving throw against spell, true if succeeds |
| `getSpellSlotInfo(caster)` | `string` | Formatted spell slot information |
| `canUpcast(caster, spell, targetSlotLevel)` | `boolean` | Checks if spell can be upcast to higher level |
| `upcastSpell(caster, spell, targets, slotLevelUsed)` | `SpellCastResult` | Upcasts spell using higher-level slot |

### SeededDiceRoller

*Also known as: Deterministic dice roller, simulation dice, seeded RNG*

*Location:* *[src/core/combat/SeededDiceRoller.ts](../src/core/combat/SeededDiceRoller.ts)*

> **Note:** Instance class — create with `new SeededDiceRoller(seed)` or `createSeededRoller(seed)`
>
> **For full documentation, see [Seeded Dice Roller](features/game/ROLLS_AND_SEEDS.md#seeded-dice-roller) and [Seeded RNG in Combat Simulations](features/game/ROLLS_AND_SEEDS.md#seeded-rng-in-combat-simulations) in ROLLS_AND_SEEDS.md.**

Deterministic D&D-style dice rolling for reproducible combat simulations. Implements the same API as `DiceRoller` but uses `SeededRNG` internally, producing deterministic results given the same seed and call sequence.

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `new SeededDiceRoller(seed: string \| SeededRNG)` | Initialize with a seed string or existing `SeededRNG` instance |

**Factory:**

| Function | Description |
|----------|-------------|
| `createSeededRoller(seed: string): SeededDiceRoller` | Create a seeded roller from a seed string (convenience factory) |

**Methods:** Mirrors the static `DiceRoller` API — see [ROLLS_AND_SEEDS.md](features/game/ROLLS_AND_SEEDS.md#api-reference) for the full table.

### CombatAI

*Also known as: AI decision engine, combat AI, NPC AI*

*Location:* *[src/core/combat/AI/CombatAI.ts](../src/core/combat/AI/CombatAI.ts)*

> **Note:** Instance class — create with `new CombatAI(config)`

Decision engine for AI-controlled combatants. Produces an `AIDecision` for each combatant's turn based on threat assessment, play style, and available actions. Deterministic given the same combat state — all randomness comes from the dice roller.

**Constructor:**

| Constructor | Description |
|-------------|-------------|
| `new CombatAI(config: AIConfig)` | Initialize with AI configuration (play styles per side) |

**Public Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `decide(combatant, combatInstance)` | `AIDecision` | Main entry point — evaluates battlefield and returns best decision |
| `assessThreat(combatant, combatInstance)` | `AIThreatAssessment` | Evaluates HP, AC, allies, enemies, resources |
| `selectTarget(enemies, style)` | `Combatant` | Normal: lowest AC; Aggressive: lowest HP |
| `selectWeapon(combatant, style)` | `WeaponEvaluation` | Evaluates equipped weapons + unarmed; returns best by style |
| `getAvailableSpells(combatant)` | `Spell[]` | Cantrips + slotted spells available to combatant |
| `selectLegendaryAction(boss, combat)` | `AIDecision \| null` | Boss-only: picks legendary action based on style and point budget |
| `getStyleForCombatant(combatant)` | `AIPlayStyle` | Effective play style (per-combatant overrides take priority) |
| `getSide(combatant)` | `'player' \| 'enemy'` | Combatant's team side |
| `getEnemies(combatant, combat)` | `Combatant[]` | All living enemy combatants |
| `getAllies(combatant, combat)` | `Combatant[]` | All living ally combatants (including self) |
| `isSupportArchetype(combatant)` | `boolean` | True if combatant has healing/buff spells |
| `averageDamageFromFormula(formula)` | `number` | Calculates expected (average) damage from a dice formula string |

#### Combat AI Types

*Location:* *[src/core/types/CombatAI.ts](../src/core/types/CombatAI.ts)*

| Type | Description | Key Properties |
|------|-------------|----------------|
| `AIPlayStyle` | Play style for AI combatants: `'normal'` or `'aggressive'` | — |
| `AIConfig` | Configuration for AI-controlled combat | `playerStyle`, `enemyStyle`, `overrides?`, `enableClassFeatures?` |
| `AIDecision` | AI's decision for a single turn | `action`, `target?`, `weaponName?`, `spellName?`, `reasoning?` |
| `AIThreatAssessment` | Battlefield state snapshot | `myHPPercent`, `myAC`, `lowestEnemyHP`, `enemyCount`, `isLowHP`, `hasSpellSlots` |
| `CombatantMetrics` | Per-combatant stats from a single combat | `totalDamageDealt`, `totalDamageTaken`, `totalHealingDone`, `spellsCast`, `criticalHits`, `hits`, `misses`, `kills`, `roundsSurvived`, `survived`, `actionsByType`, `damagePerRound` |

### AICombatRunner

*Also known as: AI combat orchestrator, simulation runner*

*Location:* *[src/core/combat/AI/AICombatRunner.ts](../src/core/combat/AI/AICombatRunner.ts)*

> **Note:** Instance class — create with `new AICombatRunner()`

Orchestrates full combat encounters with AI decision-making. Bridges `CombatAI` (decisions) and `CombatEngine` (execution). For each combatant's turn: asks AI for a decision, executes it via CombatEngine, processes legendary actions for bosses, then advances.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `runFullCombat(players, enemies, aiConfig, combatConfig?, diceRoller?)` | `AICombatResult` | Run a complete AI-controlled combat encounter with `combat`, `result`, and `metrics` |

**Result Type:**

| Type | Description |
|------|-------------|
| `AICombatResult` | `{ combat: CombatInstance, result: CombatResult, metrics: Map<string, CombatantMetrics> }` |

### CombatMetricsTracker

*Also known as: Combat statistics analyzer, metrics computer*

*Location:* *[src/core/combat/AI/CombatMetricsTracker.ts](../src/core/combat/AI/CombatMetricsTracker.ts)*

> **Note:** Instance class — create with `new CombatMetricsTracker()`

Post-hoc analysis that computes per-combatant statistics from a completed `CombatInstance` history without modifying the engine. Processes all action types: attack, spell, legendary action, use item.

**Metric computation details:**
- `roundsSurvived`: Set to `combat.roundNumber` for all combatants (both survived and defeated), representing total combat duration.
- `damagePerRound`: Computed as `totalDamageDealt / turns taken` (where turns = count of real turn actions like attack, spell, dodge, etc.). Uses turns as denominator rather than rounds survived to correctly handle asymmetric fights where not all combatants act every round.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `computeMetrics(combat)` | `Map<string, CombatantMetrics>` | Compute per-combatant metrics from completed combat |

### CombatSimulator

*Also known as: Monte Carlo simulator, combat simulation engine*

*Location:* *[src/core/combat/Simulation/CombatSimulator.ts](../src/core/combat/Simulation/CombatSimulator.ts)*

> **Note:** Instance class — create with `new CombatSimulator()`
>
> **For usage examples and detailed explanation, see [Monte Carlo Simulation](features/game/COMBAT_SYSTEM.md#monte-carlo-simulation) in COMBAT_SYSTEM.md.**

Monte Carlo combat simulation engine. Runs N independent combat simulations with seeded RNG, aggregates statistical results, and returns structured data for balance analysis. Each run gets a unique seed (`baseSeed-runIndex`). Stateless between `run()` calls.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `run(players, enemies, config)` | `SimulationResults` | Run N simulations with summary and per-combatant metrics |

**Configuration:**

| Field | Type | Description |
|-------|------|-------------|
| `runCount` | number | Number of simulations (100–10000 recommended) |
| `baseSeed` | string | Base seed — each run gets `baseSeed + index` |
| `aiConfig` | AIConfig | AI play styles per side |
| `combatConfig?` | CombatConfig | Optional combat engine configuration |
| `collectDetailedLogs?` | boolean | Save full combat log per run (memory-intensive) |
| `onProgress?` | (completed, total) => void | Progress callback after each run |
| `abortSignal?` | AbortSignal | Cancellation support (returns partial results) |

**Result Types:**

| Type | Description | Key Fields |
|------|-------------|------------|
| `SimulationResults` | Complete simulation results | `config`, `summary`, `party`, `encounter`, `perCombatantMetrics`, `enemyGenerationStats?`, `runDetails?`, `wasCancelled` |
| `EnemyGenerationRecord` | Per-enemy-type stats (regen enabled) | `name`, `count`, `hpRange`, `acRange`, `crRange` |
| `SimulationSummary` | Aggregate statistics | `totalRuns`, `playerWins`, `enemyWins`, `draws`, `playerWinRate`, `averageRounds`, `medianRounds`, `totalPlayerDeaths`, `totalEnemyDeaths` |
| `CombatantSimulationMetrics` | Per-combatant aggregate stats | `averageDamagePerRound`, `survivalRate`, `killRate`, `criticalHitRate`, `averageHitRate`, `averageHitsPerRun`, `averageMissesPerRun`, `mostUsedAction`, `damageDistribution`, `hpRemainingDistribution` |
| `HistogramBucket` | Distribution visualization bucket | `rangeStart`, `rangeEnd`, `count`, `percent` |
| `PartyConfig` | Party configuration snapshot | `memberCount`, `averageLevel`, `memberNames` |
| `EncounterConfig` | Encounter configuration snapshot | `enemyCount`, `averageCR`, `enemyNames` |
| `SimulationRunDetail` | Single run detail (detailed logs only) | `runIndex`, `seed`, `result`, `metrics` |

### BalanceValidator

*Also known as: Encounter balance checker, difficulty validator*

*Location:* *[src/core/combat/Analysis/BalanceValidator.ts](../src/core/combat/Analysis/BalanceValidator.ts)*

> **Note:** Instance class — create with `new BalanceValidator()`
>
> **For usage examples and detailed explanation, see [Simulation-Based Balance Validation](features/game/ENEMY_GENERATION.md#simulation-based-balance-validation) in ENEMY_GENERATION.md.**

Validates encounter balance using Monte Carlo simulation results. Compares actual player win rate against expected win rates per difficulty tier. Produces a `BalanceReport` with balance score, variance classification, and actionable recommendations.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `validate(players, enemies, intendedDifficulty, config)` | `BalanceReport` | Run simulations and produce balance report (convenience method) |
| `analyze(results, intendedDifficulty)` | `BalanceReport` | Analyze existing simulation results against target difficulty |

**Constants:**

| Constant | Description |
|----------|-------------|
| `EXPECTED_WIN_RATES` | Expected win rate ranges per difficulty: Easy (90-100%), Medium (70-80%), Hard (50-60%), Deadly (30-40%) |

**Result Types:**

| Type | Description | Key Fields |
|------|-------------|------------|
| `BalanceReport` | Complete balance analysis | `intendedDifficulty`, `actualDifficulty`, `balanceScore` (0-100), `playerWinRate`, `difficultyVariance`, `confidence`, `recommendations` |
| `BalanceRecommendation` | Actionable suggestion | `description`, `expectedImpact`, `confidence` |
| `DifficultyVariance` | Variance classification | `'underpowered' \| 'balanced' \| 'overpowered'` |

### ParameterSweep

*Also known as: Parameter sweep, sweep analysis*

*Location:* *[src/core/combat/Analysis/ParameterSweep.ts](../src/core/combat/Analysis/ParameterSweep.ts)*

> **Note:** Instance class — create with `new ParameterSweep()`
>
> **For usage examples and detailed explanation, see [Parameter Sweep](features/game/ENEMY_GENERATION.md#parameter-sweep) in ENEMY_GENERATION.md.**

Varies a single encounter parameter across a range and runs simulations at each data point. Produces `SweepResults` with one data point per parameter value, useful for finding difficulty sweet spots. Stateless between `sweep()` calls.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `sweep(players, baseEncounter, params, onProgress?)` | `SweepResults` | Run parameter sweep with data points |

**Sweep Variables:** `'cr'`, `'enemyCount'`, `'partyLevel'`, `'difficultyMultiplier'`, `'rarity'`, `'hpLevel'`, `'attackLevel'`, `'defenseLevel'`

**Configuration:**

| Field | Type | Description |
|-------|------|-------------|
| `variable` | SweepVariable | Which parameter to vary |
| `range` | SweepRange | `{ min, max, step }` |
| `simulationsPerPoint` | number | Simulations per data point |
| `aiConfig` | AIConfig | AI configuration |
| `baseSeed?` | string | Seed prefix — each point gets `baseSeed-value` |
| `abortSignal?` | AbortSignal | Cancellation support |

**Result Types:**

| Type | Description | Key Fields |
|------|-------------|------------|
| `SweepResults` | Complete sweep results | `variable`, `range`, `simulationsPerPoint`, `dataPoints[]`, `wasCancelled` |
| `SweepDataPoint` | Single data point | `parameterValue`, `playerWinRate`, `averageRounds`, `averageHPRemaining`, `totalPlayerDeaths`, `totalEnemyDeaths`, `medianRounds` |
| `SweepEnemyConfig` | Base enemy config | `cr?`, `rarity?`, `category?`, `archetype?`, `templateId?`, `statLevels?`, `difficultyMultiplier?` |

### ComparativeAnalyzer

*Also known as: A/B comparison, config comparison*

*Location:* *[src/core/combat/Analysis/ComparativeAnalyzer.ts](../src/core/combat/Analysis/ComparativeAnalyzer.ts)*

> **Note:** Instance class — create with `new ComparativeAnalyzer()`
>
> **For usage examples and detailed explanation, see [Comparative Analysis](features/game/ENEMY_GENERATION.md#comparative-analysis) in ENEMY_GENERATION.md.**

Compares two encounter configurations using identical-seed simulation. Both configs are simulated with the same seed sequence, eliminating dice roll variance so outcome differences are attributable to the configuration change. Stateless between `compare()` calls.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `compare(configA, configB, options)` | `ComparisonResult` | Compare two configs with deltas and significance |

**Options:**

| Field | Type | Description |
|-------|------|-------------|
| `runCount` | number | Simulations per configuration |
| `baseSeed` | string | Both configs use same seed sequence |
| `aiConfig` | AIConfig | AI configuration |
| `significanceThreshold?` | number | Alpha for significance test (default: 0.05) |
| `abortSignal?` | AbortSignal | Cancellation support |
| `onProgress?` | (completed, total, side) => void | Progress callback |

**Result Types:**

| Type | Description | Key Fields |
|------|-------------|------------|
| `ComparisonResult` | Full comparison | `labelA`, `labelB`, `resultsA`, `resultsB`, `deltas`, `combatantDeltas`, `winRateSignificance` |
| `DeltaMetrics` | Aggregate deltas (positive = favors A) | `winRateDelta`, `averageRoundsDelta`, `averageHPRemainingDelta`, `totalPlayerDeathsDelta` |
| `CombatantDelta` | Per-combatant deltas | `dprDelta`, `damageDealtDelta`, `damageTakenDelta`, `survivalRateDelta`, `killRateDelta`, `criticalHitRateDelta`, `healingDoneDelta` |
| `SignificanceResult` | Statistical significance test | `isSignificant`, `pValue`, `threshold`, `interpretation` |
| `ComparisonConfig` | One side of comparison | `players`, `enemies`, `label?`, `combatConfig?` |

### DifficultyCalculator

*Also known as: CR suggestion engine, difficulty finder*

*Location:* *[src/core/combat/Analysis/DifficultyCalculator.ts](../src/core/combat/Analysis/DifficultyCalculator.ts)*

> **Note:** Instance class — create with `new DifficultyCalculator()`
>
> **For usage examples and detailed explanation, see [Difficulty Calculator](features/game/ENEMY_GENERATION.md#difficulty-calculator) in ENEMY_GENERATION.md.**

Suggests enemy CR for a target difficulty using simulation-driven binary search. Two-phase approach: (1) XP-budget initial CR estimate, (2) simulation-driven refinement adjusting CR up/down until win rate converges. Stateless between `suggest()` calls.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `suggest(players, enemyTemplate, targetDifficulty, options)` | `DifficultySuggestion` | Suggest enemy CR with recommended CR and simulation data |

**Options:**

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `aiConfig` | AIConfig | — | AI configuration (required) |
| `combatConfig?` | CombatConfig | — | Combat engine configuration |
| `baseSeed?` | string | — | Seed prefix |
| `simulationsPerProbe?` | number | 200 | Simulations per CR probe |
| `maxIterations?` | number | 10 | Max binary search iterations |
| `enemyCount?` | number | 1 | Number of enemies in encounter |
| `abortSignal?` | AbortSignal | — | Cancellation support |
| `onProgress?` | (iteration, max, cr) => void | — | Progress callback |

**Result Types:**

| Type | Description | Key Fields |
|------|-------------|------------|
| `DifficultySuggestion` | Complete suggestion | `recommendedCR`, `winRate`, `confidenceInterval`, `marginOfError`, `converged`, `probes`, `initialCREstimate`, `suggestedEnemy`, `wasCancelled` |
| `DifficultyProbe` | Single search probe | `cr`, `winRate`, `totalRuns`, `averageRounds`, `averageHPRemaining` |
| `DifficultyEnemyTemplate` | Enemy template config | `rarity?`, `category?`, `archetype?`, `templateId?`, `statLevels?`, `difficultyMultiplier?` |
| `DifficultyCalculatorOptions` | Calculator options | See Options table above |

---

## Enemy Generation

**For usage examples, see [ENEMY_GENERATION.md](features/game/ENEMY_GENERATION.md)**

### EnemyGenerator

*Location:* *[src/core/generation/EnemyGenerator.ts](../src/core/generation/EnemyGenerator.ts)*

Deterministic enemy generator that creates balanced encounters based on party strength or target CR. All generation is seeded for reproducibility.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static generate(options: EnemyGenerationOptions)` | `CharacterSheet` | Generate a single enemy from template or by category/archetype |
| `static generateEncounter(party: CharacterSheet[], options: EncounterGenerationOptions)` | `CharacterSheet[]` | Generate encounter balanced for party (analyzes party strength) |
| `static generateEncounterByCR(options: EncounterGenerationOptions)` | `CharacterSheet[]` | Generate encounter by target CR (no party required) |
| `static getTemplateById(id: string)` | `EnemyTemplate \| undefined` | Get enemy template by ID (e.g., 'orc', 'goblin-archer') |

### CR/Level Conversion

*Location:* *[src/core/generation/CRLevelConverter.ts](../src/core/generation/CRLevelConverter.ts)*

Bidirectional conversion between Challenge Rating (CR) and character level for enemy generation and encounter balancing.

| Method | Returns | Description |
|--------|---------|-------------|
| `crToLevel(cr: number, tuning?: CRTuningConfig)` | `number` | Convert CR to character level (CR 1 = level 1, supports fractional CR) |
| `levelToCR(level: number, tuning?: CRTuningConfig)` | `number` | Convert character level to CR (inverse of crToLevel) |
| `roundLevel(level: number, minLevel?: number, maxLevel?: number)` | `number` | Round level to nearest valid character level (default: min 1, no cap) |
| `roundCR(cr: number)` | `number` | Round CR to nearest valid step (0, 1/8, 1/4, 1/2, 1, 2, etc.) |
| `formatLevel(level: number)` | `string` | Format level with fractional notation (e.g., "0 (1/4)") |
| `formatCR(cr: number)` | `string` | Format CR with fractional notation (e.g., "1/4", "1/2") |
| `createCRTuning(options?: Partial<CRTuningConfig>)` | `CRTuningConfig` | Create custom CR tuning configuration |

**For usage examples (single enemy generation, encounter generation, audio influence):** See [features/ENEMY_GENERATION.md](features/game/ENEMY_GENERATION.md#enemy-generation)

**Generation Options (EnemyGenerationOptions):**

| Property | Type | Description |
|----------|------|-------------|
| `seed` | `string` | **Required** - Base seed for deterministic generation |
| `templateId?` | `string` | Force specific template (e.g., 'orc', 'goblin-archer') |
| `rarity?` | `EnemyRarity` | Rarity tier (default: 'common') |
| `difficultyMultiplier?` | `number` | Fine-tune difficulty (default: 1.0) |
| `audioProfile?` | `AudioProfile` | Influences template selection |
| `track?` | `PlaylistTrack` | Required if audioProfile provided |

**Encounter Options (EncounterGenerationOptions):**

| Property | Type | Description |
|----------|------|-------------|
| `seed` | `string` | **Required** - Base seed for deterministic generation |
| `count` | `number` | **Required** - Number of enemies to generate |
| `difficulty?` | `EncounterDifficulty` | Party mode: easy/medium/hard/deadly (default: 'medium') |
| `targetCR?` | `number` | CR mode: Target CR for encounter |
| `baseRarity?` | `EnemyRarity` | Base rarity before leader promotion (default: 'common') |
| `difficultyMultiplier?` | `number` | Fine-tune difficulty (default: 1.0) |
| `category?` | `EnemyCategory` | Filter by category |
| `archetype?` | `EnemyArchetype` | Filter by archetype |
| `templateId?` | `string` | Force specific template for all enemies |
| `enemyMix?` | `EnemyMixMode` | Mix mode: 'uniform', 'custom', 'category', or 'random' |
| `templates?` | `string[]` | Template IDs for 'custom' mix mode |
| `audioProfile?` | `AudioProfile` | Influences template selection |
| `track?` | `PlaylistTrack` | Required if audioProfile provided |
| `enableLeaderPromotion?` | `boolean` | Auto-promote leaders for groups > 3 (default: true) |
| `allowMixedCategories?` | `boolean` | Allow mixed categories in 'random' mode (default: true) |
| `lairFeatures?` | `boolean` | Include lair action hints for bosses (default: false) |
| `minRarity?` | `EnemyRarity` | Force minimum rarity tier for all enemies |
| `maxRarity?` | `EnemyRarity` | Cap maximum rarity tier for all enemies |

**Rarity Scaling:**

| Rarity | Stat Multiplier | HP Multiplier | Signature Die | Extra Abilities | Resistances |
|--------|-----------------|---------------|----------------|-----------------|-------------|
| `common` | 1.0× | 1.0× | 1d6 | 0 | None |
| `uncommon` | 1.08× | 1.3× | 1d8 | 1 | None |
| `elite` | 1.15× | 1.7× | d10 | 2 | Type-based |
| `boss` | 1.25× | 2.2× | d12 | 3 | Type-based |

**Leader Promotion (groups > 3):**

| Enemy Count | Leader Rule |
|-------------|-------------|
| 1-3 | No leader, all same rarity |
| 4-6 | 1 enemy promoted to next rarity tier |
| 7-9 | 1 enemy promoted two tiers up |
| 10+ | 2 enemies promoted (1 one tier, 1 two tiers) |

### PartyAnalyzer

*Location:* *[src/core/combat/PartyAnalyzer.ts](../src/core/combat/PartyAnalyzer.ts)*

Analyzes party strength for encounter generation using D&D 5e encounter building rules.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static calculatePartyLevel(party: CharacterSheet[]): number` | `number` | Average party level (rounded down) |
| `static calculatePartyStrength(party: CharacterSheet[]): number` | `number` | Combined strength score |
| `static getXPBudget(party: CharacterSheet[], difficulty: EncounterDifficulty): number` | `number` | XP budget for encounter |
| `static getAverageAC(party: CharacterSheet[]): number` | `number` | Average armor class |
| `static getAverageHP(party: CharacterSheet[]): number` | `number` | Average hit points |
| `static getPartySize(party: CharacterSheet[]): number` | `number` | Party member count |
| `static getAverageDamage(party: CharacterSheet[]): number` | `number` | Estimated damage output |
| `static analyzeParty(party: CharacterSheet[]): PartyAnalysis` | `PartyAnalysis` | Complete analysis with all stats |

**PartyAnalysis Interface:**

| Property | Type | Description |
|----------|------|-------------|
| `averageLevel` | `number` | Average party level |
| `partySize` | `number` | Number of party members |
| `averageAC` | `number` | Average armor class |
| `averageHP` | `number` | Average hit points |
| `averageDamage` | `number` | Estimated damage output |
| `totalStrength` | `number` | Abstract strength score |
| `easyXP` | `number` | XP budget for easy difficulty |
| `mediumXP` | `number` | XP budget for medium difficulty |
| `hardXP` | `number` | XP budget for hard difficulty |
| `deadlyXP` | `number` | XP budget for deadly difficulty |

### Encounter Balance Constants

*Location:* *[src/constants/EncounterBalance.ts](../src/constants/EncounterBalance.ts)*

D&D 5e official encounter building tables for balanced encounters.

**XP Budget Per Level:** `XP_BUDGET_PER_LEVEL[level][difficulty]`

| Level | Easy | Medium | Hard | Deadly |
|-------|-------|--------|-------|--------|
| 1 | 25 | 50 | 75 | 100 |
| 5 | 250 | 500 | 750 | 1000 |
| 10 | 600 | 1200 | 1800 | 2400 |
| 15 | 1600 | 3200 | 4800 | 6400 |
| 20 | 5000 | 10000 | 15000 | 20000 |

**CR to XP Conversion:** `CR_TO_XP[cr]`

| CR | XP | CR | XP | CR | XP |
|----|-----|----|-----|----|
| 0 | 10 | 5 | 1800 | 15 | 13000 |
| 1/8 | 25 | 6 | 2300 | 20 | 25000 |
| 1/4 | 50 | 10 | 5900 | 30+ | Scales up |

**Utility Functions:**

| Function | Returns | Description |
|----------|---------|-------------|
| `getXPForCR(cr: number)` | `number` | Convert CR to XP |
| `getCRFromXP(xp: number)` | `number` | Convert XP to CR |
| `applyTuning(xpBudget: number, tuningFactor: number)` | `number` | Apply difficulty tuning factor |
| `getXPBudgetPerLevel(level: number, difficulty: EncounterDifficulty)` | `number` | Get XP budget for single character |
| `getXPBudgetForParty(levels: number[], difficulty: EncounterDifficulty)` | `number` | Get total XP budget for party |
| `getEncounterMultiplier(enemyCount: number)` | `number` | Get encounter multiplier for group size |
| `calculateAdjustedXP(enemyCRs: number[], multiplier: number)` | `number` | Calculate adjusted XP with multiplier |
| `getAveragePartyLevel(levels: number[])` | `number` | Calculate average party level |

### EnemyEquipmentGenerator
*Also known as: Enemy equipment manager, gear generator*

*Location:* *[src/core/generation/EnemyEquipmentGenerator.ts](../src/core/generation/EnemyEquipmentGenerator.ts)*

Generates equipment for enemy characters based on archetype and rarity. Equipment selection is deterministic and uses seeded RNG for reproducibility.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static generate(options: EnemyEquipmentGenerationOptions)` | `EquipmentConfig` | Generate equipment configuration with weapon, armor, and optional shield |
| `static getEquipmentName(templateId: string)` | `string` | Get actual equipment name from template ID |
| `static getAllTemplates()` | `EquipmentTemplate[]` | Get all equipment templates |
| `static getTemplateById(id: string)` | `EquipmentTemplate \| undefined` | Get equipment template by ID |

**EquipmentTemplate Interface:**

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier |
| `name` | `string` | Display name |
| `type` | `'weapon' \| 'armor' \| 'shield'` | Equipment type |
| `archetype` | `EnemyArchetype[]` | Applicable archetypes |
| `rarity` | `EnemyRarity[]` | Applicable rarity tiers |
| `damage?` | `string` | Damage dice (e.g., "1d8") for weapons |
| `acBonus?` | `number` | AC bonus for armor/shields |

**EquipmentConfig Interface:**

| Property | Type | Description |
|----------|------|-------------|
| `weapon?` | `EquipmentTemplate` | Selected weapon template |
| `armor?` | `EquipmentTemplate` | Selected armor template |
| `shield?` | `EquipmentTemplate` | Selected shield template (if applicable) |

### SpellcastingGenerator
*Also known as: Enemy spell system, caster generator*

*Location:* *[src/core/generation/SpellcastingGenerator.ts](../src/core/generation/SpellcastingGenerator.ts)*

Generates innate spellcasting abilities for enemy casters. Unlike player spellcasting, enemies use a simplified system with predefined spell lists.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static generateSpellList(options: SpellcastingGenerationOptions)` | `SpellcastingConfig` | Generate spell list with seed string |
| `static generateSpellListWithRNG(options: SpellcastingGenerationOptionsWithRNG)` | `SpellcastingConfig` | Same as above but accepts SeededRNG directly |
| `static getSpellSlotsForCR(cr: number)` | `Record<number, number>` | Get spell slot configuration for a given CR |
| `static shouldHaveSpellcasting(archetype: EnemyArchetype, rarity: EnemyRarity)` | `boolean` | Check if enemy archetype/rarity combo should have spellcasting |
| `static archetypeCanCast(archetype: EnemyArchetype)` | `boolean` | Check if archetype has spellcasting capability |
| `static getSpellListForArchetype(archetype: EnemyArchetype)` | `SpellList \| undefined` | Get complete spell list for an archetype |
| `static spellToFeature(spell: InnateSpell)` | `Record<string, unknown> & { isSpell: boolean }` | Convert spell to Feature object |
| `static spellsToFeatures(config: SpellcastingConfig)` | `Array<Record<string, unknown> & { isSpell: boolean }>` | Convert all spells in config to Feature array |

**InnateSpell Interface:**

> **Note:** `InnateSpell` extends `Spell` (see [Spell](#spell)). The table below shows only the enemy-specific fields. All base `Spell` fields (`damage_dice`, `damage_type`, `saving_throw`, `attack_roll`, `components`, `icon`, `image`, etc.) are also available via inheritance. `SpellCaster.castSpell()` handles both naming conventions transparently (`spell.damage_dice ?? spell.damage`).

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier *(required on InnateSpell)* |
| `name` | `string` | Display name |
| `level` | `number` | Spell level (0 = cantrip, 1-9 = spell level) *(required)* |
| `school` | `string` | Magical school (evocation, necromancy, etc.) *(required)* |
| `effect` | `string` | Description of what spell does *(required)* |
| `damage?` | `string` | Damage dice (e.g., "2d6") — enemy format; `SpellCaster` falls back from `damage_dice` |
| `save?` | `string` | Save type (e.g., "DEX") — enemy format; `SpellCaster` falls back from `saving_throw` |
| `damageType?` | `string` | Damage type for resistance calculations |
| `range?` | `number` | Range in feet |
| `concentration?` | `boolean` | Whether spell requires concentration |
| `tags?` | `string[]` | Classification tags for AI and status effect detection (see [Spell Tags](#spell)) |

**SpellcastingConfig Interface:**

| Property | Type | Description |
|----------|------|-------------|
| `cantrips` | `InnateSpell[]` | Cantrips enemy knows (always available) |
| `spells` | `InnateSpell[]` | Spells enemy knows (may have limited slots) |
| `slots` | `Record<number, number>` | Spell slots available per level |

### LegendaryGenerator
*Also known as: Boss action system, legendary action generator*

*Location:* *[src/core/generation/LegendaryGenerator.ts](../src/core/generation/LegendaryGenerator.ts)*

Generates legendary actions and resistances for boss-tier enemies. Bosses receive 3 legendary actions per round and 3 legendary resistances per day.

**Methods:**

| Method | Returns | Description |
|--------|---------|-------------|
| `static generate(options: { archetype: EnemyArchetype, cr: number, seed: string })` | `LegendaryConfig` | Generate legendary configuration with seed string |
| `static generateWithRNG(options: { archetype: EnemyArchetype, cr: number, rng: SeededRNG })` | `LegendaryConfig` | Same as above but accepts SeededRNG directly |
| `static getResistancesForCR(cr: number)` | `number` | Get legendary resistances per day for a given CR |
| `static getActionById(id: string)` | `LegendaryAction \| undefined` | Get legendary action by ID |
| `static getActionsForArchetype(archetype: EnemyArchetype)` | `LegendaryAction[]` | Get all legendary actions for an archetype |
| `static shouldHaveLegendary(rarity: EnemyRarity)` | `boolean` | Check if rarity tier should have legendary actions |

**LegendaryAction Interface:**

| Property | Type | Description |
|----------|------|-------------|
| `id` | `string` | Unique identifier |
| `name` | `string` | Display name |
| `description` | `string` | Detailed description |
| `cost` | `number` | Cost in legendary action points (1-3) |
| `effect` | `string` | Effect description for combat system |
| `damage?` | `string` | Damage dice if this action deals damage |
| `damageType?` | `string` | Damage type for damaging actions |
| `archetypes` | `EnemyArchetype[]` | Archetypes this action is appropriate for |
| `tags?` | `string[]` | Tags for filtering (movement, damage, control, etc.) |

**LegendaryConfig Interface:**

| Property | Type | Description |
|----------|------|-------------|
| `resistances` | `number` | Number of legendary resistances per day |
| `actions` | `LegendaryAction[]` | Array of legendary actions available to this boss |
| `lairActionHint?` | `string` | Optional lair action hint for encounter design |

### Boss Enhancements

Boss-tier enemies receive special enhancements beyond standard rarity scaling:

**Legendary Resistances:**
- 3 per day for CR 1-10
- 4 per day for CR 11-15
- 5 per day for CR 16-20
- 6 per day for CR 21+

**Legendary Actions:**
- 3 actions available per round
- At least one movement option guaranteed
- Actions selected from archetype-specific pool

**Boss Name Generation:**
- Epic titles added to base name (e.g., "Grognak the Destroyer")
- Titles selected from archetypal pools
- Examples: "the Destroyer", "Lord of Ruin", "the Unbroken"

**Ultimate Ability:**
- Once-per-encounter ability
- Enhanced signature ability (2× damage dice)
- Marked with `uses_per_encounter: 1` and `max_uses_per_encounter: 1`

**Note:** Boss enemies do NOT receive spellcasting - they get ultimate abilities instead.

### Audio Stat Influence

Audio profile affects enemy stat distribution during generation. This is a subtle flavor modifier, not a massive power shift.

**Frequency Band → Stat Mapping:**

| Audio Dominance | Stat Bonus | Max Bonus |
|-----------------|-------------|------------|
| Bass dominance | +1 STR, +1 CON | +2 total |
| Treble dominance | +1 DEX | +2 total |
| Mid dominance | +1 WIS, +1 CHA | +2 total |
| Balanced (no clear dominance) | +1 to all abilities (smaller) | +2 total |

**Implementation Notes:**
- Applied after base stat calculation
- Capped at MAX_AUDIO_INFLUENCE (2) to prevent extreme values
- Additive to rarity scaling, not multiplicative
- Determined by comparing bass_dominance, treble_dominance, and mid_dominance values

### Enemy Type Definitions

*Location:* *[src/core/types/Enemy.ts](../src/core/types/Enemy.ts)*

**EnemyCategory:**

| Value | Description |
|--------|-------------|
| `humanoid` | Civilized races that fight with weapons/armor |
| `beast` | Natural animals and magical creatures |
| `undead` | Undead creatures with necrotic resistance and poison immunity |
| `dragon` | Dragon type creatures with elemental immunities and breath weapons |
| `fiend` | Fiendish creatures with fire/cold resistance and poison immunity |
| `construct` | Construct creatures with poison/psychic immunity and no healing |
| `elemental` | Elemental creatures with immunity to their element type |
| `monstrosity` | Monstrosities with varied unique abilities |

**EnemyRarity:**

| Value | Stat Multiplier | Signature Die | Extra Abilities |
|--------|-----------------|----------------|-----------------|
| `common` | 1.0× | 1d6 | 0 |
| `uncommon` | 1.1× | 1d8 | 1 |
| `elite` | 1.25× | d10 | 2 |
| `boss` | 1.5× | d12 | 3 |

**EnemyArchetype:**

| Value | Description |
|--------|-------------|
| `brute` | High HP, high damage, melee-focused |
| `archer` | Ranged specialist, high accuracy, lower HP |
| `support` | Buffs allies, debuffs enemies, control abilities |

**EnemyMixMode:**

| Value | Description |
|--------|-------------|
| `uniform` | All enemies use same template (default) |
| `custom` | Use specific templates array |
| `category` | Random mix of enemies from same category |
| `random` | Completely random enemy mix from all templates |

**EncounterDifficulty:**

| Value | Description |
|--------|-------------|
| `easy` | 40-50% of medium XP budget |
| `medium` | Standard balanced fight (100%) |
| `hard` | 150-200% of medium XP budget |
| `deadly` | 250%+ of medium XP budget |

**Type Guards:**

| Function | Returns | Description |
|----------|---------|-------------|
| `isValidEnemyCategory(value: unknown)` | `boolean` (type predicate) | Check if valid enemy category |
| `isValidEnemyRarity(value: unknown)` | `boolean` (type predicate) | Check if valid rarity tier |
| `isValidEnemyArchetype(value: unknown)` | `boolean` (type predicate) | Check if valid archetype |
| `isValidEncounterDifficulty(value: unknown)` | `boolean` (type predicate) | Check if valid difficulty |

### Enemy Template Files

**For usage examples, see [ENEMY_GENERATION.md](features/game/ENEMY_GENERATION.md)**

The following template files contain enemy definitions organized by category:

| Template File | Location | Description |
|---------------|----------|-------------|
| **Humanoid** | [`src/constants/DefaultEnemies.ts`](../src/constants/DefaultEnemies.ts) (`category: 'humanoid'` rows) | Basic civilized enemies (orc, goblin, etc.) |
| **Beast** | [`src/constants/DefaultEnemies.ts`](../src/constants/DefaultEnemies.ts) (`category: 'beast'` rows) | Natural animals and magical creatures |
| **Undead** | [`src/constants/EnemyTemplates/Undead.ts`](../src/constants/EnemyTemplates/Undead.ts) | Undead creatures with necrotic resistance and poison immunity |
| **Fiend** | [`src/constants/EnemyTemplates/Fiend.ts`](../src/constants/EnemyTemplates/Fiend.ts) | Fiendish creatures with fire/cold resistance and poison immunity |
| **Elemental** | [`src/constants/EnemyTemplates/Elemental.ts`](../src/constants/EnemyTemplates/Elemental.ts) | Elemental creatures with immunity to their element type |
| **Construct** | [`src/constants/EnemyTemplates/Construct.ts`](../src/constants/EnemyTemplates/Construct.ts) | Construct creatures with poison/psychic immunity and no healing |
| **Dragon** | [`src/constants/EnemyTemplates/Dragon.ts`](../src/constants/EnemyTemplates/Dragon.ts) | Dragon type creatures with elemental immunities and breath weapons |
| **Monstrosity** | [`src/constants/EnemyTemplates/Monstrosity.ts`](../src/constants/EnemyTemplates/Monstrosity.ts) | Monstrosities with varied unique abilities |

---

## Equipment System

*Location:* *[src/core/equipment/](../src/core/equipment/)*, `src/core/types/Equipment.ts`, `src/core/generation/EquipmentGenerator.ts`

**For comprehensive documentation, see [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md)**

### Equipment Types

*Also known as: Item mods, enchantments, affixes, bonuses*

*Location:* *[src/core/types/Equipment.ts](../src/core/types/Equipment.ts)*

#### EquipmentPropertyType

Available equipment property types:

| Type | Description |
|------|-------------|
| `stat_bonus` | +1 STR, +2 DEX, etc. |
| `skill_proficiency` | Proficiency or expertise in skills |
| `ability_unlock` | Darkvision, flight, etc. |
| `passive_modifier` | Damage resistance, speed bonus, AC bonus |
| `special_property` | Finesse, versatile, two-handed, etc. |
| `damage_bonus` | +1d6 fire damage, etc. |
| `stat_requirement` | Minimum stat required to use |

#### EquipmentCondition

Conditional property triggers:

| Type | Value |
|------|-------|
| `vs_creature_type` | string (e.g., "undead", "dragon") |
| `at_time_of_day` | "day" \| "night" \| "dawn" \| "dusk" |
| `wielder_race` | string (race name) |
| `wielder_class` | string (class name) |
| `while_equipped` | boolean |
| `on_hit` | boolean |
| `on_damage_taken` | boolean |
| `custom` | value: string, description: string |

#### Equipment Interfaces

| Type | Description | Location |
|------|-------------|----------|
| `EquipmentProperty` | Single property with type, target, value, optional condition | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `EnhancedEquipment` | Full equipment definition with properties, features, skills, spells, damage, AC, icon, image | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `EquipmentModification` | Enchantment/curse applied to equipment with properties and additions | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `EnhancedInventoryItem` | Inventory item with quantity, equipped status, modifications | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `EffectApplicationResult` | Result of applying/removing equipment effects | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `EquipmentValidationResult` | Result of validating equipment data | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `SpawnRandomOptions` | Options for filtering random equipment spawns | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `TreasureHoardResult` | Result of generating treasure hoard | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `BoxDropPool` | Single entry in a box drop pool (weight, itemName, quantity, gold) | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `BoxDrop` | A single drop slot containing a weighted pool of possible items | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `BoxContents` | Box configuration (drops array and consumeOnOpen flag) | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |
| `BoxOpenResult` | Result of opening a box (items array, gold total, consumeBox flag) | [src/core/types/Equipment.ts](../src/core/types/Equipment.ts) |

### EquipmentEffectApplier
*Also known as: Equipment effects manager, item bonus applier, equip/unequip handler*

*Location:* *[src/core/equipment/EquipmentEffectApplier.ts](../src/core/equipment/EquipmentEffectApplier.ts)*

Static class for applying and removing equipment effects when equipping/unequipping items. All equipment effects stack by default.

| Method | Returns | Description |
|--------|---------|-------------|
| `equipItem(character, equipment, instanceId?)` | `EffectApplicationResult` | Apply all effects from equipping an item (properties, features, skills, spells). `applied: false` if stat requirements not met. Idempotent: re-equipping same item returns `applied: true` without duplicating effects. |
| `unequipItem(character, equipmentName, instanceId?)` | `EffectApplicationResult` | Remove all effects from unequipping an item |
| `reapplyEquipmentEffects(character)` | `EffectApplicationResult` | Re-apply all equipment effects for updates/level-ups |
| `getActiveEffects(character)` | `EquipmentProperty[]` | Get array of all active equipment properties on character |
| `evaluateACFormula(formula, dexMod)` | `number` | Evaluate an armor AC formula string. Supports flat values (`"16"`), light armor (`"11 + DEX"`), and medium armor (`"14 + min(DEX, 2)"`) |

### EquipmentValidator
*Also known as: Equipment validation, equipment data checker, property validator*

*Location:* *[src/core/equipment/EquipmentValidator.ts](../src/core/equipment/EquipmentValidator.ts)*

Validates equipment data structures including complete equipment objects, individual properties, feature/skill references, damage info, spawn weights, and modifications.

#### Core Validation

| Method | Returns | Description |
|--------|---------|-------------|
| `validateEquipment(equipment)` | `EquipmentValidationResult` | Validate complete equipment object (name, type, rarity, weight, properties, features, skills, spells, damage, AC, weapon properties, spawn weight, template, tags) |
| `validateProperty(property)` | `EquipmentValidationResult` | Validate single equipment property (type, target, value, condition, stackable, description) |

#### Reference Validation

| Method | Returns | Description |
|--------|---------|-------------|
| `validateEquipmentFeatureReference(featureId)` | `boolean` | Check if feature ID exists in FeatureQuery |
| `validateEquipmentSkillReference(skillId)` | `boolean` | Check if skill ID exists in SkillQuery |
| `validateFeatureReference(featureRef, index)` | `EquipmentValidationResult` | Validate feature reference (string ID or inline mini-feature object) |
| `validateSkillReference(skillId, index?)` | `EquipmentValidationResult` | Validate skill reference with optional array index for error messages |

#### Field Validation

| Method | Returns | Description |
|--------|---------|-------------|
| `validateDamageInfo(damage)` | `EquipmentValidationResult` | Validate damage info (supports string format "1d8 slashing" or object format with dice, damageType, versatile) |
| `validateSpawnWeight(weight)` | `EquipmentValidationResult` | Validate spawn weight (non-negative number, 0 = never random but still usable) |
| `validateModification(modification)` | `EquipmentValidationResult` | Validate equipment modification (id, name, appliedAt, source, properties, addsFeatures, addsSkills, addsSpells) |
| `validateCondition(condition)` | `EquipmentValidationResult` | Validate equipment condition (type, value, description for custom) |
| `validateMiniFeature(miniFeature)` | `EquipmentValidationResult` | Validate inline equipment mini-feature (id, name, description, effects array, source) |
| `validateACBonus(acBonus)` | `EquipmentValidationResult` | Validate AC bonus value (non-negative finite number) |
| `validateWeaponProperties(weaponProperties)` | `EquipmentValidationResult` | Validate weapon properties array (supports range format "range_MIN_MAX") |

### EquipmentModifier
*Also known as: Equipment enchantment system, item modification API, equipment curse/upgrade handler*

*Location:* *[src/core/equipment/EquipmentModifier.ts](../src/core/equipment/EquipmentModifier.ts)*

Static class for equipment modification including enchanting (positive effects), cursing (negative effects), upgrading (improving properties), and template application.

**Modification Operations:**
| Method | Returns | Description |
|--------|---------|-------------|
| `enchant(equipment, itemName, enchantment, character?)` | `CharacterEquipment` | Apply positive modification (adds to `modifications` array) |
| `applyTemplate(equipment, itemName, templateId, character?)` | `CharacterEquipment` | Apply predefined template by ID |
| `curse(equipment, itemName, curse, character?)` | `CharacterEquipment` | Apply negative modification (adds to `modifications` array) |
| `upgrade(equipment, itemName, upgrade, character?)` | `CharacterEquipment` | Improve existing properties (same as enchant, semantic difference) |
| `removeModification(equipment, itemName, modificationId, character?)` | `CharacterEquipment` | Remove specific modification by ID |
| `disenchant(equipment, itemName, character?)` | `CharacterEquipment` | Remove all enchantments (keep curses) |
| `liftCurse(equipment, itemName, character?)` | `CharacterEquipment` | Remove all curses (keep enchantments) |
| `removeAllModifications(equipment, itemName, character?)` | `CharacterEquipment` | Remove all modifications (both enchantments and curses) |

**Query Methods:**
| Method | Returns | Description |
|--------|---------|-------------|
| `getCombinedEffects(equipment, itemName, instanceId?)` | `EquipmentProperty[]` | Get all properties from base item + modifications |
| `hasTemplate(equipment, itemName, templateId)` | `boolean` | Check if template is applied |
| `isCursed(equipment, itemName)` | `boolean` | Check if item has any curse modifications |
| `isEnchanted(equipment, itemName)` | `boolean` | Check if item has any enchantment modifications |
| `getAppliedTemplates(equipment, itemName)` | `string[]` | Get list of applied template IDs |
| `getModificationHistory(equipment, itemName)` | `EquipmentModification[]` | Get all modifications in application order |
| `getModificationSources(equipment, itemName)` | `string[]` | Get list of unique modification sources |
| `countModificationsBySource(equipment, itemName)` | `Record<string, number>` | Count modifications grouped by source |
| `getItemSummary(equipment, itemName)` | `ItemSummary \| null` | Get item summary with modifications and flags |

**Factory Methods:**
| Method | Returns | Description |
|--------|---------|-------------|
| `createModification(id, name, properties, source)` | `EquipmentModification` | Create EquipmentModification object |
| `generateModificationId(prefix?)` | `string` | Generate unique modification ID (timestamp-based) |

For usage examples, see [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md#equipment-modification).

### EquipmentSpawnHelper

*Also known as: Loot spawner, equipment batch generator, treasure hoard system*

*Location:* *[src/core/equipment/EquipmentSpawnHelper.ts](../src/core/equipment/EquipmentSpawnHelper.ts)*

Batch spawning utilities for equipment. Spawns from lists, by rarity, by tags, randomly, from templates, and treasure hoards.

| Method | Returns | Description |
|--------|---------|-------------|
| `spawnFromList(itemNames: string[], rng?: SeededRNG)` | `(EnhancedEquipment \| undefined)[]` | Spawn multiple items from array of names (undefined for missing) |
| `spawnByRarity(rarity, count: number, rng?: SeededRNG)` | `EnhancedEquipment[]` | Spawn items of specific rarity (common/uncommon/rare/very_rare/legendary) |
| `spawnByTags(tags: string[], count: number, rng?: SeededRNG, options?: SpawnRandomOptions)` | `EnhancedEquipment[]` | Spawn items with specific tags using weighted selection |
| `spawnRandom(count: number, rng: SeededRNG, options?: SpawnRandomOptions)` | `EnhancedEquipment[]` | Spawn random equipment respecting spawn weights |
| `spawnFromTemplate(templateId: string, baseItemName?: string)` | `EnhancedEquipment \| null` | Spawn item from template ID (null if not found) |
| `spawnTreasureHoard(cr: number, rng: SeededRNG)` | `TreasureHoardResult` | Spawn treasure hoard based on challenge rating |
| `addToCharacter(character: CharacterSheet, items: EnhancedEquipment[], equip?: boolean)` | `CharacterSheet` | Add spawned equipment to character inventory |
| `openBoxForCharacter(character: CharacterSheet, boxName: string, rng: SeededRNG)` | `{ character, result } \| null` | Open a named box in the character's inventory, remove it, add contents — see [BoxOpener](#boxopener) |

For usage examples, see [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md#batch-spawning).

### BoxOpener

*Also known as: Loot box opener, pack unboxer, drop generator*

*Location:* *[src/core/equipment/BoxOpener.ts](../src/core/equipment/BoxOpener.ts)*

Static utility class for opening `type: 'box'` equipment items and generating their contents. Supports guaranteed containers (like adventure packs), probability-based loot boxes, gold drops, quantity parameters for bulk items, and nested boxes (which are added unopened). All results are deterministic when given the same `SeededRNG` seed.

#### Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `openBox(box: Equipment, rng: SeededRNG, inventory?: EnhancedInventoryItem[])` | `BoxOpenResult` | Open a box and generate its contents. If `inventory` provided and box has `openRequirements`, validates requirements first and consumes required items. `success: false` if requirements not met. |
| `checkRequirements(box: Equipment, inventory: EnhancedInventoryItem[])` | `BoxOpenError \| null` | Check if box opening requirements are met. `null` if all satisfied, or `BoxOpenError` with details of first unmet requirement. |
| `canOpen(box: Equipment, inventory: EnhancedInventoryItem[])` | `boolean` | Simple boolean check for UI use. `true` if box can be opened with given inventory. |
| `getRequirementsDescription(box: Equipment)` | `string \| null` | Human-readable description of requirements. `null` if none, or string like "Requires: Iron Key" or "Requires: 3 Lockpicks". |
| `isBox(equipment: Equipment)` | `boolean` | `true` if the equipment has `type: 'box'` and a `boxContents` property. |
| `previewContents(box: Equipment)` | `BoxPreview` | Preview all possible items, gold range, and requirements without opening. Useful for UI tooltips. |

#### BoxOpenResult

| Property | Type | Description |
|----------|------|-------------|
| `success` | `boolean` | Whether the box was successfully opened. `false` if requirements not met. |
| `items` | `BaseEquipment[]` | All items generated from the box drops (empty if not opened) |
| `gold` | `number` | Total gold awarded from gold-type drops |
| `consumeBox` | `boolean` | Whether the box should be removed from inventory (controlled by `boxContents.consumeOnOpen`) |
| `error` | `BoxOpenError?` | Error details if box could not be opened (requirements not met) |
| `consumedItems` | `{ name: string; quantity: number }[]?` | Items consumed from inventory to open the box (only when requirements exist) |

#### Box Type Interfaces

| Interface | Key Properties | Description |
|-----------|---------------|-------------|
| `BoxDropPool` | `weight`, `itemName?`, `quantity?`, `gold?` | Single entry in a drop pool. Weights in a pool should sum to 100. `itemName` and `gold` are mutually exclusive. |
| `BoxDrop` | `pool: BoxDropPool[]` | One drop slot — exactly one entry from the pool is selected per drop. |
| `BoxContents` | `drops: BoxDrop[]`, `consumeOnOpen?`, `openRequirements?` | Full box configuration. `consumeOnOpen` defaults to `true`. `openRequirements` is an optional array of items that must be consumed to open. |
| `BoxOpenRequirement` | `itemName`, `quantity?` | A single requirement to open a box. `itemName` is the item to consume, `quantity` defaults to 1. Gold requirements use `"Gold Coin"` as itemName. |
| `BoxOpenError` | `code`, `message`, `requirement?` | Error returned when box cannot be opened. `code` is `'MISSING_ITEM'`, `'INSUFFICIENT_QUANTITY'`, or `'NO_BOX_CONTENTS'`. |

**For usage examples (openBox, isBox, previewContents, locked boxes with requirements):** See [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md#boxopener-class)

#### Box Behavior Rules

- **Guaranteed containers**: Pools with a single entry (weight 100) always drop that item.
- **Probability boxes**: Multiple pool entries with different weights — one is selected per drop.
- **Nested boxes**: If a drop resolves to another `type: 'box'` item, it is added to inventory unopened (no recursive opening).
- **Quantity**: `BoxDropPool.quantity` creates multiple copies of the same item in one drop (e.g., `quantity: 10` for Torch adds 10 torch items).
- **Gold drops**: Use `gold` instead of `itemName` in a pool entry for a gold award.
- **Deterministic**: Same seed + same box = same result every time.
- **Opening requirements**: Boxes with `openRequirements` require consuming items from inventory. All requirements must be met (atomic operation). Gold requirements use `"Gold Coin"` as itemName with quantity.

For comprehensive examples and all box definitions, see [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md#box-equipment-type).

### EquipmentGenerator
*Also known as: Equipment manager, inventory system, gear handler, starting equipment provider*

*Location:* *[src/core/generation/EquipmentGenerator.ts](../src/core/generation/EquipmentGenerator.ts)*

Manages equipment assignment, inventory, and equipped items for characters. Supports extensibility through ExtensionManager for custom equipment. All equipment lookups check both default and custom equipment databases.

#### Equipment Initialization

| Method | Returns | Description |
|--------|---------|-------------|
| `getStartingEquipment(characterClass: Class)` | `{ weapons, armor, items }` | Get starting equipment for a class (weapons, armor, items arrays) |
| `initializeEquipment(characterClass: Class)` | `CharacterEquipment` | Initialize complete equipment with starting gear, auto-equips primary weapon and armor |

#### Inventory Management

| Method | Returns | Description |
|--------|---------|-------------|
| `addItem(equipment, itemName, quantity?)` | `CharacterEquipment` | Add item to inventory |
| `removeItem(equipment, itemName, quantity?)` | `CharacterEquipment` | Remove item from inventory |
| `equipItem(equipment, itemName, character?)` | `CharacterEquipment` | Equip item and apply equipment effects to character if provided |
| `unequipItem(equipment, itemName, character?)` | `CharacterEquipment` | Unequip item and remove equipment effects from character if provided |
| `getInventoryList(equipment)` | `EnhancedInventoryItem[]` | Get flattened array of all inventory items |
| `getEquipmentByType(equipment, type)` | `EnhancedInventoryItem[]` | Get items from specific equipment category |

#### Equipment Modification

| Method | Returns | Description |
|--------|---------|-------------|
| `addModification(equipment, itemName, modification, instanceId?, character?)` | `CharacterEquipment` | Add enchantment/curse to item, reapply effects if equipped |
| `removeModification(equipment, itemName, modificationId, character?)` | `CharacterEquipment` | Remove modification from item, reapply remaining effects if equipped |
| `getActiveEffects(equipment, itemName, instanceId?)` | `EquipmentProperty[]` | Get all active properties from base equipment and modifications |

#### Data Lookup

| Method | Returns | Description |
|--------|---------|-------------|
| `getEquipmentDataStatic(itemName)` | `EnhancedEquipment \| undefined` | Get equipment data from extended database (defaults + custom) |

For equipment properties, enchanting, and custom equipment examples, see [EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md).

---

## Enchantment Library

*Also known as: Enchantment registry, curse library, equipment buff system*

*Location:* *[src/utils/enchantmentLibrary.ts](../src/utils/enchantmentLibrary.ts)*

The Enchantment Library provides a comprehensive collection of predefined enchantments and curses that can be applied to equipment at runtime using `EquipmentModifier`. All enchantments are `EquipmentModification` objects designed to be applied via `EquipmentModifier.enchant()` for positive effects or `EquipmentModifier.curse()` for negative curses.

### Available Collections

#### Weapon Enchantments (`WEAPON_ENCHANTMENTS`)

| Property | Description |
|----------|-------------|
| `plusOne` | +1 to attack and damage rolls |
| `plusTwo` | +2 to attack and damage rolls |
| `plusThree` | +3 to attack and damage rolls |
| `flaming` | +1d6 fire damage on hit, sheds bright light |
| `frost` | +1d6 cold damage on hit |
| `shocking` | +1d6 lightning damage on hit |
| `thundering` | +1d6 thunder damage on hit, creates thunderous clap |
| `acidic` | +1d6 acid damage on hit |
| `poison` | +1d6 poison damage on hit |
| `holy` | +1d6 radiant damage on hit |
| `vampiric` | Regain 1d6 HP when dealing damage |
| `vorpalEdge` | Critical hits on 19-20 |
| `keenEdge` | Critical hits on 18-20 |
| `mighty` | Weapon damage dice increased by one step |
| `returning` | Weapon returns to wielder's hand after being thrown |
| `lifestealing` | Regain 2d6 HP when dealing damage |

#### Armor Enchantments (`ARMOR_ENCHANTMENTS`)

| Property | Description |
|----------|-------------|
| `plusOne` | +1 Armor Class |
| `plusTwo` | +2 Armor Class |

#### Resistance Enchantments (`RESISTANCE_ENCHANTMENTS`)

| Property | Description |
|----------|-------------|
| `fire` | Resistance to fire damage |
| `cold` | Resistance to cold damage |
| `lightning` | Resistance to lightning damage |
| `acid` | Resistance to acid damage |
| `poison` | Resistance to poison damage |
| `necrotic` | Resistance to necrotic damage |
| `radiant` | Resistance to radiant damage |
| `thunder` | Resistance to thunder damage |
| `all` | Resistance to all damage types |

#### Curses (`CURSES`)

| Property | Description |
|----------|-------------|
| `minusOne` | -1 penalty to attack and damage rolls |
| `minusTwo` | -2 penalty to attack and damage rolls |
| `weakness` | -4 Strength while equipped |
| `feeblemind` | -4 Intelligence while equipped |
| `clumsiness` | -4 Dexterity while equipped |
| `frailty` | -4 Constitution while equipped |
| `foolishness` | -4 Wisdom while equipped |
| `repulsiveness` | -4 Charisma while equipped |
| `fireVulnerability` | Vulnerability to fire damage (double damage) |
| `coldVulnerability` | Vulnerability to cold damage (double damage) |
| `lifesteal` | Wielder takes 1d4 necrotic damage when dealing damage |
| `attunement` | Once equipped, cannot be removed unless targeted by remove curse |
| `berserker` | Must attack each round or take disadvantage on all attacks, +1 to attack/damage |
| `heavyBurden` | Equipment weight is doubled, -5 walking speed |
| `lightSensitivity` | Disadvantage on attacks and perception in bright light |
| `invisibility` | Invisible while equipped, but disadvantage on attacks |
| `hallucinations` | 25% chance each round to see enemies as allies and vice versa |
| `bloodMoney` | Wielder takes 1d4 damage when dealing damage to enemies |

#### Combo Enchantments (`ALL_ENCHANTMENTS`)

Special multi-effect enchantments:

| Property | Description |
|----------|-------------|
| `holyAvenger` | +3 enhancement, +2d6 radiant vs fiends/undead, +5 saves vs spells |
| `dragonSlayer` | +2 enhancement, +3d6 damage vs dragons, fire resistance |
| `demonHunter` | +1 enhancement, +2d6 damage vs fiends |
| `undeadBane` | +1 enhancement, +2d6 radiant damage vs undead |

### Stat Boosting Enchantments

Functions that create stat-boosting enchantments with configurable bonus levels (1-4):

| Function | Parameter | Returns | Description |
|----------|-----------|---------|-------------|
| `createStrengthEnchantment` | `bonus: 1 \| 2 \| 3 \| 4` | `EquipmentModification` | Enchantment adding +bonus to STR |
| `createDexterityEnchantment` | `bonus: 1 \| 2 \| 3 \| 4` | `EquipmentModification` | Enchantment adding +bonus to DEX |
| `createConstitutionEnchantment` | `bonus: 1 \| 2 \| 3 \| 4` | `EquipmentModification` | Enchantment adding +bonus to CON |
| `createIntelligenceEnchantment` | `bonus: 1 \| 2 \| 3 \| 4` | `EquipmentModification` | Enchantment adding +bonus to INT |
| `createWisdomEnchantment` | `bonus: 1 \| 2 \| 3 \| 4` | `EquipmentModification` | Enchantment adding +bonus to WIS |
| `createCharismaEnchantment` | `bonus: 1 \| 2 \| 3 \| 4` | `EquipmentModification` | Enchantment adding +bonus to CHA |

**For usage examples:** See [features/EQUIPMENT_SYSTEM.md#creating-stat-boosting-enchantments](features/game/EQUIPMENT_SYSTEM.md#creating-stat-boosting-enchantments)

### Query Functions

| Function | Parameter | Returns | Description |
|----------|-----------|---------|-------------|
| `getEnchantment` | `id: string` | `EquipmentModification \| undefined` | Get a specific enchantment by its ID |
| `getCurse` | `id: string` | `EquipmentModification \| undefined` | Get a specific curse by its ID |
| `getAllEnchantments` | - | `EquipmentModification[]` | Get all enchantments (weapons, armor, resistances, combo) |
| `getAllCurses` | - | `EquipmentModification[]` | Get all curses |
| `getEnchantmentsByType` | `type: 'weapon' \| 'armor' \| 'resistance' \| 'combo'` | `EquipmentModification[]` | Get enchantments filtered by type |

**For usage examples (applying enchantments, curses, stat boosts):** See [features/EQUIPMENT_SYSTEM.md#applying-enchantments](features/game/EQUIPMENT_SYSTEM.md#applying-enchantments)

---

## Magic Items and Equipment Templates

*Also known as: Magic item library, prebuilt equipment catalog, equipment template system*

*Location:* *[src/utils/equipmentConstants.ts](../src/utils/equipmentConstants.ts)*

The equipment library provides a comprehensive collection of 34 pre-built magic items and 9 item creation templates that demonstrate all capabilities of the Advanced Equipment System. These examples serve as both reference implementations and test fixtures for the equipment system.

### Available Collections

#### Magic Items (`MAGIC_ITEMS`)

**Weapons (4 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Flame Tongue` | Rare | +1d6 fire damage on hit, sheds bright light, grants Ignition feature |
| `Vorpal Sword` | Legendary | +3 to attack/damage, decapitation on natural 20 |
| `Frost Brand` | Rare | +1d6 cold damage on hit, fire resistance, extinguish flames |
| `Dragonslayer Longsword` | Very Rare | +1 to attack/damage, +2d6 vs dragons |

**Armor (3 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Mithral Shirt` | Uncommon | AC 12 + DEX (max 2), counts as light armor |
| `+1 Plate Armor` | Rare | Fixed AC 19, stealth disadvantage |
| `Elven Chain` | Rare | AC 16, counts as light, no proficiency required |

**Wondrous Items - Stat Bonuses (3 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Belt of Giant Strength (Hill Giant)` | Rare | Strength becomes 21 |
| `Amulet of Proof Against Detection` | Uncommon | Hidden from divination, +1 saves vs spells |
| `Headband of Intellect` | Uncommon | Intelligence becomes 19 |

**Wondrous Items - Skill Proficiencies (2 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Boots of Elvenkind` | Uncommon | Stealth expertise, silent steps |
| `Gloves of Thievery` | Uncommon | Thieves' tools expertise, Sleight of Hand proficient |

**Wondrous Items - Movement (3 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Boots of Speed` | Rare | +10 speed, grants Freedom of Movement & Haste features |
| `Boots of Striding and Springing` | Uncommon | +10 speed, triple jump distance |
| `Boots of Flying` | Rare | Fly 60ft, grants Flight feature |

**Wondrous Items - Defense (3 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Ring of Protection` | Rare | +1 AC and saves (stackable) |
| `Amulet of Proof Against Poison` | Uncommon | Poison immunity and condition immunity |
| `Cloak of Protection` | Uncommon | +1 AC and saves (stackable) |

**Wondrous Items - Vision (2 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Goggles of Night` | Uncommon | Darkvision 60ft |
| `Lantern of Revealing` | Uncommon | Reveals invisible creatures, sheds light |

**Spell-Granting Items (3 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Ring of Spell Storing` | Rare | Store up to 5 spell levels |
| `Pearl of Power (3rd Level)` | Uncommon | Recover one 3rd level spell slot per day |
| `Wand of Magic Missiles` | Uncommon | 7 charges of Magic Missile |

**Cursed Items (3 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `-1 Cursed Sword` | Rare | -1 to attack/damage, attunement curse |
| `Belt of Strength Drain (Cursed)` | Uncommon | -4 Strength, appears as Belt of Giant Strength |
| `Helmet of Opposite Alignment (Cursed)` | Rare | Changes alignment to opposite |

**Conditional Items (4 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Moon Sickle` | Rare | +1 attack/damage, +1d6 radiant at night |
| `Sun Blade` | Rare | +2 attack/damage, +1d8 radiant in daylight, -1 at night |
| `Dwarf-Forged Armor` | Rare | AC 15 + DEX, +2 AC and +1 saves for dwarves |
| `Wizard's Staff` | Uncommon | +1 spell attack and save DC for wizards |

**Template-Based Items (2 items)**
| Item | Rarity | Description |
|------|--------|-------------|
| `Flaming Longsword` | Rare | Uses `flaming_weapon_template` |
| `Frost Longsword` | Rare | Uses `frost_weapon_template` |

#### Magic Equipment Templates (`MAGIC_EQUIPMENT_TEMPLATES`)

Templates that can be applied to base equipment to create magic variants:

| Template ID | Type | Description |
|-------------|------|-------------|
| `plus_one_weapon` | Weapon | +1 to attack and damage rolls |
| `plus_two_weapon` | Weapon | +2 to attack and damage rolls |
| `plus_three_weapon` | Weapon | +3 to attack and damage rolls |
| `flaming_weapon_template` | Weapon | +1d6 fire damage, sheds light |
| `frost_weapon_template` | Weapon | +1d6 cold damage |
| `shocking_weapon_template` | Weapon | +1d6 lightning damage |
| `vicious_weapon_template` | Weapon | +1 attack/damage, +1d8 extra damage (self-damage) |
| `plus_one_armor` | Armor | +1 AC bonus |
| `plus_two_armor` | Armor | +2 AC bonus |

### Query Functions

| Function | Parameter | Returns | Description |
|----------|-----------|---------|-------------|
| `getMagicItem` | `name: string` | `EnhancedEquipment \| undefined` | Get a specific magic item by name |
| `getMagicItemsByType` | `type: 'weapon' \| 'armor' \| 'item'` | `EnhancedEquipment[]` | Get all magic items of a specific type |
| `getMagicItemsByRarity` | `rarity: 'common' \| 'uncommon' \| 'rare' \| 'very_rare' \| 'legendary'` | `EnhancedEquipment[]` | Get all magic items of a specific rarity |
| `getCursedItems` | — | `EnhancedEquipment[]` | Get all cursed items (items with 'cursed' tag) |
| `getItemsWithProperty` | `propertyType: string` | `EnhancedEquipment[]` | Get all items with a specific property type |
| `applyTemplate` | `baseEquipment: EnhancedEquipment, templateId: string` | `EnhancedEquipment \| null` | Apply a template to base equipment, returns enhanced item or null if template not found |

**For usage examples (querying items, applying templates, registration with ExtensionManager):** See [features/EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md#magic-items-and-templates)

---

## Extensibility System

*Location:* *[src/core/extensions/](../src/core/extensions/)*

**For comprehensive extensibility documentation, see [EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)**

The extensibility system allows runtime customization of ALL procedural generation lists with spawn rate control.

### Quick Reference

**Supported Categories:**

| Category | Description |
|----------|-------------|
| `equipment` | Weapons, armor, items |
| `equipment.templates` | Complete equipment templates |
| `spells` | Arcane and divine magic |
| `races` | Character races |
| `classes` | Character classes |
| `classFeatures` | Class abilities |
| `racialTraits` | Racial abilities |
| `skills` | Character skills |
| `skillLists` | Per-class skill selections |
| `appearance.*` | Body types, skin tones, hair, eyes, facial features |

### ExtensionManager

*Also known as: Content registry, customization manager, spawn rate controller, mod registration system*

*Location:* *[src/core/extensions/ExtensionManager.ts](../src/core/extensions/ExtensionManager.ts)*

Singleton registry for managing runtime customization of procedural generation lists with spawn rate control.

**For usage examples and detailed guides:** See [features/EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)

---

**Types:**

| Type | Description |
|------|-------------|
| `ExtensionCategory` | All extensible category names (equipment, spells, races, classes, skills, appearance, etc.) |
| `ImageSupportedCategory` | Categories that support icon/image fields: `spells`, `skills`, `classFeatures`, `racialTraits`, `equipment`, `races.data`, `classes.data` |
| `SpawnMode` | Spawn mode: `'relative'` | `'absolute'` | `'default'` | `'replace'` |
| `ExtensionOptions` | Registration options: mode, weights, validate |
| `ImageOverride` | Image patch: identifier, icon, image, appliedAt |
| `RegistrationEntry` | Batch registration: category, items, options |
| `ValidationResult` | Validation result: valid, errors, warnings |

---

**Method Reference:**

| Method | Returns | Description |
|--------|---------|-------------|
| `getInstance()` | `ExtensionManager` | Returns singleton instance |
| `register(category, items, options?)` | `void` | Register items for a category with optional weights/mode |
| `registerMultiple(registrations[])` | `void` | Register multiple categories in a single call |
| `get(category)` | `any[]` | Get combined defaults + custom items |
| `getDefaults(category)` | `any[]` | Get default items only |
| `getCustom(category)` | `any[]` | Get custom items only |
| `setWeights(category, weights)` | `void` | Set spawn weights for items |
| `getWeights(category)` | `Record<string, number>` | Get current weights |
| `getDefaultWeights(category)` | `Record<string, number>` | Get default weights only |
| `setMode(category, mode)` | `void` | Set spawn mode for category |
| `getMode(category)` | `SpawnMode` | Get current spawn mode |
| `hasCustomData(category)` | `boolean` | Check if category has custom data |
| `getInfo(category?)` | `Record<string, any>` | Get detailed info about one or all categories |
| `getRegisteredCategories()` | `ExtensionCategory[]` | List all categories with custom data |
| `reset(category)` | `void` | Reset category to defaults |
| `resetAll()` | `void` | Reset all categories to defaults |
| `validate(category, items)` | `ValidationResult` | Validate items against category schema |
| `exportCustomData()` | `Record<string, any>` | Export all custom data |
| `exportCustomDataForCategory(category)` | `any[]` | Export custom data for single category |
| `batchAddIcons(category, iconMap, identifierKey?)` | `number` | Add icons to items matching names/IDs. Returns count updated. Validates URLs first. |
| `batchAddImages(category, imageMap, identifierKey?)` | `number` | Add images to items matching names/IDs. Returns count updated. Validates URLs first. |
| `batchUpdateImages(category, predicate, updates)` | `number` | Update icon/image on all items matching predicate. Returns count updated. |
| `batchByCategory(category, property, valueToImageMap)` | `number` | Add icons/images by property value (e.g., school, rarity). Returns count updated. |
| `getImageOverrides()` | `Map<ImageSupportedCategory, ImageOverride[]>` | Get all image overrides for all categories. |
| `getImageOverridesForCategory(category)` | `ImageOverride[]` | Get image overrides for a specific category. |
| `restoreImageOverrides(category, overrides)` | `void` | Restore saved image overrides (for persistence). |
| `clearImageOverrides(category)` | `void` | Clear all image overrides for a category. |
| `clearAllImageOverrides()` | `void` | Clear all image overrides for all categories. |

---

**Spawn Modes:**

| Mode | Behavior | Use Case |
|------|----------|----------|
| `relative` | Custom items added to default pool with custom weights | Add custom items to existing pool |
| `absolute` | Only custom items can spawn (ignore defaults) | Themed content packs, complete replacement |
| `default` | All items (default + custom) have equal weight | Disable custom spawn weights |
| `replace` | Clear previous custom data before registering new items | Hot-reload content packs during development |

**Image Supported Categories:**

The following categories support `icon` and `image` fields for batch operations:

| Category | Entity Type | Identifier Key |
|----------|-------------|----------------|
| `spells` | Spell | `name` or `id` |
| `skills` | CustomSkill | `id` |
| `classFeatures` | ClassFeature | `id` |
| `racialTraits` | RacialTrait | `id` |
| `equipment` | EnhancedEquipment | `name` |
| `races.data` | RaceDataEntry | `name` (race name) |
| `classes.data` | ClassDataEntry | `name` (class name) |

**For batch image usage examples (batchAddIcons, batchUpdateImages, batchByCategory):** See [features/EXTENSIBILITY_GUIDE.md#batch-image-operations](features/game/EXTENSIBILITY_GUIDE.md#batch-image-operations)

### FeatureQuery

*Also known as: Feature registry, class feature system, racial trait system*

*Location:* *[src/core/features/FeatureQuery.ts](../src/core/features/FeatureQuery.ts)*

Query and validation layer for class features and racial traits stored in ExtensionManager.

**For usage examples and detailed guides:** See [features/EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)

---

**Types:**

| Type | Location | Description |
|------|----------|-------------|
| `ClassFeature` | `src/core/features/FeatureQuery.ts` | Class feature with id, name, description, type, class, level, prerequisites, effects, source, tags, lore, icon, image |
| `RacialTrait` | `src/core/features/FeatureQuery.ts` | Racial trait with id, name, description, race, optional subrace, prerequisites, effects, source, tags, lore, icon, image |
| `FeatureType` | `src/core/types/Character.ts` | Feature type: `'passive'` | `'active'` | `'resource'` | `'trigger'` |
| `FeatureEffectType` | `src/core/types/Character.ts` | Effect type: `'stat_bonus'` | `'skill_proficiency'` | `'ability_unlock'` | `'passive_modifier'` | `'resource_grant'` | `'spell_slot_bonus'` |
| `FeatureEffect` | `src/core/types/Character.ts` | Feature effect with type, target, value, optional condition, description |
| `FeaturePrerequisite` | `src/core/types/Character.ts` | Prerequisite with level, abilities, class, race, subrace, features, skills, spells, custom |
| `ValidationResult` | `src/core/features/FeatureValidator.ts` | Validation result with valid, errors, unmet |
| `CharacterFeature` | `src/core/types/Character.ts` | Stored feature on character with featureId, name, gainedAtLevel, source, state, choices |
| `CharacterTrait` | `src/core/types/Character.ts` | Stored trait on character with traitId, name, source |

**Method Reference:**

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `getInstance()` | - | `FeatureQuery` | Returns singleton instance |
| `getClassFeatures()` | `class`, `level?` | `ClassFeature[]` | Get all features for class (filtered by level, reads from ExtensionManager with caching) |
| `getClassFeaturesForLevel()` | `class`, `level` | `ClassFeature[]` | Get features for specific class level (reads from ExtensionManager with caching) |
| `getClassFeatureById()` | `featureId` | `ClassFeature \| undefined` | Find feature by ID |
| `getAllClassFeatures()` | - | `Map<string, ClassFeature[]>` | Get all class features by class (builds index from EM data with caching) |
| `getRacialTraits()` | `race` | `RacialTrait[]` | Get traits for race (reads from ExtensionManager with caching) |
| `getRacialTraitsForSubrace()` | `race`, `subrace` | `RacialTrait[]` | Get base + subrace-specific traits (reads from ExtensionManager with caching) |
| `getBaseRacialTraits()` | `race` | `RacialTrait[]` | Get only base traits (no subrace, reads from ExtensionManager with caching) |
| `getSubraceTraits()` | `race`, `subrace` | `RacialTrait[]` | Get only subrace-specific traits (reads from ExtensionManager with caching) |
| `getAvailableSubraces()` | `race` | `string[]` | Get sorted list of available subraces (checks RACE_DATA, derives from EM data) |
| `getRacialTraitById()` | `traitId` | `RacialTrait \| undefined` | Find trait by ID |
| `getAllRacialTraits()` | - | `Map<string, RacialTrait[]>` | Get all racial traits by race (builds index from EM data with caching) |
| `validatePrerequisites()` | `feature`, `character` | `ValidationResult` | Validate any feature/trait prerequisites (delegates to FeatureValidator) |
| `validateFeaturePrerequisites()` | `feature`, `character` | `ValidationResult` | Validate class feature prerequisites (delegates to FeatureValidator) |
| `validateTraitPrerequisites()` | `trait`, `character` | `ValidationResult` | Validate racial trait prerequisites (delegates to FeatureValidator) |
| `canGainFeature()` | `feature`, `character` | `boolean` | Check if character can gain feature |
| `getRegisteredClasses()` | - | `Class[]` | Get all classes with features |
| `getRegisteredRaces()` | - | `Race[]` | Get all races with traits |
| `getQueryStats()` | - | `{ totalClassFeatures, totalRacialTraits, classesWithFeatures, racesWithTraits }` | Get registry statistics (computed from ExtensionManager data) |
| `exportRacialTraits()` | - | `Record<string, RacialTrait[]>` | Export racial traits (reads from ExtensionManager; for class features, use ExtensionManager.get('classFeatures')) |
| `getEquipmentFeatures()` | `equipmentName` | `ClassFeature[]` | Get features that can be granted by equipment (static) |
| `isValidEquipmentFeature()` | `featureId` | `boolean` | Check if feature can be granted by equipment (static) |

---

### FeatureValidator

*Also known as: Feature validation system, class feature validator, racial trait validator*

*Location:* *[src/core/features/FeatureValidator.ts](../src/core/features/FeatureValidator.ts)*

Utility class for validating class features and racial traits against strict schemas. All methods are static.

**For detailed validation rules and runtime behavior:** See [features/PREREQUISITES.md#validation-system](features/game/PREREQUISITES.md#validation-system)

---

**Types:**

| Type | Location | Description |
|------|----------|-------------|
| `ValidationResult` | `src/core/features/FeatureValidator.ts` | Validation result with `valid: boolean` and `errors: string[]` |

---

**Method Reference:**

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `validateClassFeature()` | `feature: unknown` | `ValidationResult` | Validate class feature schema (id, name, description, type, class, level, source, prerequisites, effects) |
| `validateRacialTrait()` | `trait: unknown` | `ValidationResult` | Validate racial trait schema (id, name, description, race, source, subrace, prerequisites, effects) |
| `validateClassFeatures()` | `features: unknown[]` | `ValidationResult` | Validate array of class features with index-based error reporting |
| `validateRacialTraits()` | `traits: unknown[]` | `ValidationResult` | Validate array of racial traits with index-based error reporting |
| `validateEffect()` | `effect: unknown` | `ValidationResult` | Validate feature effect (type, target, value, condition) |
| `validatePrerequisites()` | `prerequisites: unknown` | `ValidationResult` | Validate prerequisite object (level, abilities, class, race, subrace, features, skills, spells) |

---

### WeightedSelector

*Also known as: Weighted random selector, spawn probability calculator*

*Location:* *[src/core/extensions/WeightedSelector.ts](../src/core/extensions/WeightedSelector.ts)*

Utility class for weighted random selection supporting different spawn modes for probability calculation.

#### Types

| Type | Description |
|------|-------------|
| `SelectionMode` | Spawn mode: `'relative'` \| `'absolute'` \| `'default'` \| `'replace'` |
| `SeededRNG` | RNG interface with `next()` method and `seed` property |
| `WeightedSelectionOptions` | Options: `mode`, `allowDuplicates`, `fallbackToEqualWeights` |

#### Method Reference

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `select()` | `items`, `weights`, `rng`, `mode?` | `T \| null` | Select single item using weighted random |
| `selectMultiple()` | `items`, `weights`, `rng`, `count`, `mode?` | `T[]` | Select multiple items using weighted random |
| `getProbabilities()` | `items`, `weights`, `mode?` | `Record<string, number>` | Calculate probability for each item (0-1) |
| `normalizeWeights()` | `weights`, `mode` | `Record<string, number>` | Normalize weights to sum to 1.0 |
| `getItemKey()` | `item` | `string` | Extract unique key from item for weight lookup |

**Selection Modes:**

| Mode | Behavior | Weight Calculation |
|------|----------|-------------------|
| `relative` | Items without explicit weight use weight of 1.0 | Explicit weights respected, others default to 1.0 |
| `absolute` | Only items with explicit weights can be selected | Items without weight have 0.0 probability |
| `default` | All items have equal weight regardless of explicit weights | All items get weight of 1.0 |

---

### SkillQuery

*Location:* *[src/core/skills/SkillQuery.ts](../src/core/skills/SkillQuery.ts)*

*Also known as: Skill registry, custom skill system, proficiency manager*

Query and validation layer for character skills stored in ExtensionManager.

**For comprehensive guide, examples, and best practices:** See [features/EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)

#### Types

| Type | Description | Location |
|------|-------------|----------|
| `CustomSkill` | Registered skill with ID, name, ability, source, prerequisites, icon, image | [src/core/skills/SkillQuery.ts](../src/core/skills/SkillQuery.ts) |
| `SkillPrerequisite` | Prerequisites for skills (level, abilities, class, race, skills, features, spells) | [src/core/skills/SkillQuery.ts](../src/core/skills/SkillQuery.ts) |
| `SkillValidationResult` | Validation result with valid flag and errors array | [src/core/skills/SkillValidator.ts](../src/core/skills/SkillValidator.ts) |
| `SkillQueryStats` | Statistics about registered skills (totals, by ability, categories) | [src/core/skills/SkillQuery.ts](../src/core/skills/SkillQuery.ts) |
| `SkillProficiency` | Character skill proficiency with level and source | [src/core/types/Character.ts](../src/core/types/Character.ts) |
| `SkillListDefinition` | Class skill list with count, available skills, selection weights, and expertise settings. Register via `manager.register('skillLists', [...])` to control skill selection weights per class | [src/core/skills/SkillTypes.ts](../src/core/skills/SkillTypes.ts) |
| `SkillSelectionWeights` | Weighted skill selection with spawn mode (`'relative'`, `'absolute'`, `'default'`) and skill weight multipliers. Higher weight = more likely to be selected. Weight of 0 excludes skill from selection | [src/core/skills/SkillTypes.ts](../src/core/skills/SkillTypes.ts) |

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `getInstance()` | `SkillQuery` | Returns singleton instance |
| `getSkill(id)` | `CustomSkill \| undefined` | Get skill by ID |
| `getAllSkills()` | `CustomSkill[]` | Get all registered skills (reads from ExtensionManager with caching) |
| `getSkillsByAbility(ability)` | `CustomSkill[]` | Get skills for specific ability (builds index from EM data with caching) |
| `getSkillsByCategory(category)` | `CustomSkill[]` | Get skills in a specific category (builds index from EM data with caching) |
| `getCategories()` | `string[]` | Get all categories in use (derived from EM data) |
| `getSkillsBySource(source)` | `CustomSkill[]` | Get skills by source (default or custom) |
| `getAvailableSkills(character)` | `CustomSkill[]` | Get skills character can learn (prerequisites met) |
| `validatePrerequisites(skill, character)` | `SkillValidationResult` | Validate skill prerequisites (delegates to SkillValidator) |
| `validateSkill(skill)` | `SkillValidationResult` | Validate skill data structure (delegates to SkillValidator) |
| `isValidSkill(id)` | `boolean` | Check if skill ID exists in registry |
| `getSkillCount()` | `number` | Get total skill count |
| `getQueryStats()` | `SkillQueryStats` | Get statistics about registered skills |

---

### SkillValidator

*Location:* *[src/core/skills/SkillValidator.ts](../src/core/skills/SkillValidator.ts)*

*Also known as: Skill validation system, proficiency validator*

Utility class for validating custom skills, skill proficiencies, and skill list definitions. All methods are static.

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `validateSkill(skill: unknown)` | `SkillValidationResult` | Validate skill schema including required fields, ID format, ability, source |
| `validateSkills(skills: unknown[])` | `SkillValidationResult` | Validate multiple skills with index-based error reporting |
| `validateSkillProficiency(proficiency: unknown)` | `SkillValidationResult` | Validate skill proficiency (skillId, level, source) |
| `validateSkillProficiencies(proficiencies: unknown[])` | `SkillValidationResult` | Validate array of skill proficiencies |
| `validateSkillListDefinition(skillList: unknown)` | `SkillValidationResult` | Validate class skill list (class, skillCount, availableSkills, expertiseCount) |
| `validateSkillPrerequisites(prerequisites, character)` | `SkillValidationResult` | Validate prerequisites against character |
| `isValidAbility(ability: string)` | `ability is Ability` | Check if valid ability score (STR, DEX, CON, INT, WIS, CHA) |
| `isValidSkillId(id: string)` | `boolean` | Check if skill ID follows lowercase_with_underscores format |

**Note:** For detailed prerequisite validation rules, see [features/PREREQUISITES.md](features/game/PREREQUISITES.md).

---

### Skill Prerequisites

**For comprehensive guide, examples, and best practices:** See [features/PREREQUISITES.md](features/game/PREREQUISITES.md)

Skills can have prerequisites that must be met before a character can gain proficiency in them. This allows for advanced skills that require base skills, specific features, spells, ability scores, level, class, or race.

**Validation:**
- `SkillValidator.validateSkillPrerequisites(skill, character)` - Validate prerequisites against character
- `SkillQuery.validatePrerequisites(skill, character)` - Validate via registry

---

### SpellQuery

*Location:* *[src/core/spells/SpellQuery.ts](../src/core/spells/SpellQuery.ts)*

*Also known as: Spell registry, magic system, spellcaster manager*

Query and validation layer for spells stored in ExtensionManager.

**For comprehensive guide, examples, and best practices:** See [features/EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)

#### Types

| Type | Description | Location |
|------|-------------|----------|
| `RegisteredSpell` | Registered spell with ID, name, level, school, source, prerequisites, icon, image | [src/core/spells/SpellQuery.ts](../src/core/spells/SpellQuery.ts) |
| `Spell` | Base spell interface with name, level, school, properties | [src/core/spells/SpellTypes.ts](../src/core/spells/SpellTypes.ts) |
| `SpellPrerequisite` | Prerequisites for spells (level, abilities, class, features, spells, skills) | [src/core/spells/SpellTypes.ts](../src/core/spells/SpellTypes.ts) |
| `ValidationResult` | Validation result with valid flag, errors, and warnings | [src/core/spells/SpellValidator.ts](../src/core/spells/SpellValidator.ts) |
| `SpellSchool` | Magic schools: Abjuration, Conjuration, Divination, Enchantment, Evocation, Illusion, Necromancy, Transmutation | [src/core/spells/SpellTypes.ts](../src/core/spells/SpellTypes.ts) |

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `getInstance()` | `SpellQuery` | Returns singleton instance |
| `getSpell(spellId)` | `RegisteredSpell \| undefined` | Get spell by ID |
| `getSpells()` | `RegisteredSpell[]` | Get all spells (reads from ExtensionManager with caching) |
| `getSpellsByLevel(level)` | `RegisteredSpell[]` | Get spells of specific level 0-9 (queries ExtensionManager, builds index with caching) |
| `getSpellsBySchool(school)` | `RegisteredSpell[]` | Get spells of specific school (queries ExtensionManager, builds index with caching) |
| `getSpellsForClass(class)` | `RegisteredSpell[]` | Get spells available to a class (filters by classes property) |
| `getAvailableSpells(character)` | `RegisteredSpell[]` | Get spells character can learn (prerequisites met) |
| `getSpellsBySource(source)` | `RegisteredSpell[]` | Get spells by source (default or custom) |
| `getClassSpellList(class)` | `{ cantrips: string[], spells_by_level: Record<number, string[]> } \| undefined` | Get spell list for a class (reads from ExtensionManager) |
| `getSpellSlotsForClass(class, level)` | `Record<number, number> \| undefined` | Get spell slots for class/level (delegates to constants helper) |
| `validatePrerequisites(spell, character)` | `SpellValidationResult` | Validate spell prerequisites (delegates to SpellValidator) |
| `validateSpell(spell)` | `SpellValidationResult` | Validate spell schema (delegates to SpellValidator) |
| `hasSpell(spellId)` | `boolean` | Check if spell exists |
| `getSpellCount()` | `number` | Get total spell count |
| `getQueryStats()` | `{ totalSpells, defaultSpells, customSpells, spellsByLevel, spellsBySchool, classesWithSpells }` | Get registry statistics (total, by source, by level, by school) |

---

### SpellValidator

*Location:* *[src/core/spells/SpellValidator.ts](../src/core/spells/SpellValidator.ts)*

*Also known as: Spell validation system, magic validator*

Utility class for validating spells and their prerequisites. All methods are static.

#### Method Reference

| Method | Returns | Description |
|--------|---------|-------------|
| `validateSpell(spell: unknown)` | `SpellValidationResult` | Validate spell schema including prerequisites |
| `validateSpells(spells: unknown[])` | `SpellValidationResult` | Validate array of spells |
| `validatePrerequisites(prerequisites: unknown)` | `SpellValidationResult` | Validate prerequisite object structure |
| `validateSpellPrerequisites(prerequisites, character)` | `SpellValidationResult` | Validate prerequisites against character |
| `isValidAbility(ability: string)` | `ability is Ability` | Check if valid ability score |
| `isValidSchool(school: string)` | `school is Spell['school']` | Check if valid spell school |
| `isValidSpellLevel(level: number)` | `boolean` | Check if valid spell level (0-9) |

**Note:** For detailed prerequisite validation rules, see [features/PREREQUISITES.md](features/game/PREREQUISITES.md).

---

### Spell Prerequisites

**For comprehensive guide, examples, and best practices:** See [features/PREREQUISITES.md](features/game/PREREQUISITES.md)

Spells can have prerequisites that must be met before a spellcaster can learn them. This allows for specialized spells that require specific features, abilities, spells, skills, level, or class.

**Validation:**
- `SpellValidator.validateSpellPrerequisites(prerequisites, character)` - Validate prerequisites against character
- `SpellValidator.validateSpell(spell)` - Validate spell schema including prerequisites

---

### Custom Races

*Also known as: Race customization system, custom race registration*

**For comprehensive guide, examples, and best practices:** See [features/CUSTOM_CONTENT.md](features/game/CUSTOM_CONTENT.md)

The engine supports custom races through the ExtensionManager. Custom races can define ability score bonuses, speed, traits, and available subraces.

#### API Interfaces

*Location:* *[src/utils/constants.ts](../src/utils/constants.ts)*

**RaceDataEntry** - Complete interface definition: [features/CUSTOM_CONTENT.md](features/game/CUSTOM_CONTENT.md#racedataentry-interface)

| Property | Type | Description |
|----------|------|-------------|
| `ability_bonuses` | `Partial<Record<Ability, number>>` | Ability score bonuses (e.g., `{ STR: 2, DEX: 1 }`) |
| `speed` | number | Base speed in feet |
| `traits` | string[] | Array of trait IDs for this race |
| `subraces?` | string[] | Optional: Available subraces for this race |

**Helper Functions:**
- `getRaceData(race: string)` - Get race data from default or custom races

---

### Subrace Support

**For comprehensive guide, examples, and best practices:** See [features/CUSTOM_CONTENT.md](features/game/CUSTOM_CONTENT.md)

Characters can have a subrace property (e.g., 'High Elf', 'Hill Dwarf'). Subraces allow for more granular racial trait assignment and prerequisite validation.

#### Types

| Type | Location | Description |
|------|----------|-------------|
| `CharacterSheet` | [src/core/types/Character.ts](../src/core/types/Character.ts) | Has optional `subrace?: string` property |
| `FeaturePrerequisite` | [src/core/types/Character.ts](../src/core/types/Character.ts) | Can include `subrace?: string` requirement |
| `RacialTrait` | [src/core/features/FeatureQuery.ts](../src/core/features/FeatureQuery.ts) | Optional `subrace?: string` for subrace-specific traits |

**FeatureQuery Methods:**

| Method | Parameters | Returns | Description |
|--------|-----------|---------|-------------|
| `getRacialTraitsForSubrace()` | `race`, `subrace` | `RacialTrait[]` | Get traits for specific subrace |
| `validatePrerequisites()` | `feature`, `character` | `ValidationResult` | Validates subrace requirements |

---

### Custom Classes

*Also known as: Class customization system, custom class registration, template-based classes*

**For comprehensive guide, examples, and best practices:** See [features/CUSTOM_CONTENT.md](features/game/CUSTOM_CONTENT.md)

The engine supports template-based custom classes through the ExtensionManager. Custom classes can extend existing D&D 5e base classes or be defined from scratch.

#### API Interfaces

*Location:* *[src/utils/constants.ts](../src/utils/constants.ts)*

**ClassDataEntry** - Complete interface definition with JSDoc comments: [features/CUSTOM_CONTENT.md](features/game/CUSTOM_CONTENT.md#classdataentry-interface)

| Property | Type | Description |
|----------|------|-------------|
| `name` | string | Class name |
| `primary_ability` | Ability | Primary ability score |
| `hit_die` | number | Hit die size (e.g., 10 for d10) |
| `saving_throws` | Ability[] | Saving throw proficiencies |
| `is_spellcaster` | boolean | Whether class can cast spells |
| `skill_count` | number | Number of skills to choose |
| `available_skills` | string[] | Available skills for this class |
| `has_expertise` | boolean | Whether class has expertise |
| `expertise_count?` | number | Number of expertise choices |
| `baseClass?` | Class | For template-based classes: base class to inherit from |
| `audio_preferences?` | object | Audio trait preferences for class affinity |

**Helper Functions:**

| Function | Parameters | Returns | Description |
|----------|-----------|---------|-------------|
| `getClassData()` | `className` | `ClassDataEntry \| undefined` | Get class data from default or custom classes |
| `getClassSpellList()` | `className` | `{ cantrips: string[], spells_by_level: Record<number, string[]> } \| undefined` | Get spell list for class |
| `getSpellSlotsForClass()` | `className`, `level` | `Record<number, number> \| undefined` | Get spell slots for class |

---

## Directory Client

*Location:* *[src/directory.ts](../src/directory.ts)*

*Also known as: track directory, playlist directory, generative directory, APEX extract reader*

Typed access to the published Track (File 1), Playlist (File 2), and Generative (File 3) Directory extracts: curated, attested APEX v1 containers on Arweave that a client reads with small byte-range requests, no server, and never the whole file. Import from the `playlist-data-engine/directory` subpath; the default entry does not export it. Usage examples: [USAGE_IN_OTHER_PROJECTS.md](USAGE_IN_OTHER_PROJECTS.md#directory-client).

### createDirectoryClient

*Location:* *[src/directory/client.ts](../src/directory/client.ts)*

The query layer's front door. One closure holds the three readers (each with its own open single-flight), the derived caches, and the download wiring. Bare `createDirectoryClient()` is the happy path: shipped pins, default gateways, caching on. Only an unpublished kind throws the sentinel (see [Sentinels](#sentinels)); every other failure propagates as the reader's own raw error.

| Function | Returns | Description |
|----------|---------|-------------|
| `createDirectoryClient(config?)` | `DirectoryClient` | Builds the client; every config field optional |

#### Configuration Options

| Option | Type | Description |
|--------|------|-------------|
| `txIds` | `Partial<DirectoryTxIds>` | Override any of the three default directory tx ids (`main`, `playlist`, `generative`) |
| `gateways` | `DirectoryGateways` | Override the gateway bases (`base`, `freshBase`) |
| `publishedAt` | `number` | Publish timestamp (unix ms) of the pinned batch; drives the fresh-window gateway rule. Set alongside a `txIds` override the package's pins do not know |
| `extractVersion` | `number` | The publish's extract format version; stamped into the sparse download store so a store built against an older format is swept on republish |
| `spanGapBytes` | `number` | Gap threshold for merging nearby rowid reads into one range request. Cached mode only; fresh mode pins its own tighter gap |
| `noCache` | `boolean` | Fresh mode (`arweave-fresh`): skips every cache, every read is a real round trip. Default is cached mode (`arweave-cached`) |
| `freshBurstMs` | `number` | Fresh burst window: internal calls of one user action share a single open, then the reader retires |
| `now` | `() => number` | Injectable clock for the fresh-window rule and cache TTLs (tests) |
| `fetchImpl` | `typeof fetch` | Injectable fetch (tests, custom transports) |

#### Client Properties

| Property | Type | Description |
|----------|------|-------------|
| `mode` | `'arweave-fresh' \| 'arweave-cached'` | Cache mode, frozen at construction |
| `gateway` | `string` | Gateway currently serving main-directory reads (live getter, protocol stripped, display only) |
| `playlistGateway` | `string \| null` | Gateway serving Playlist Directory reads (live getter; null until that reader has opened) |
| `searchSupported` | `boolean` | True once an open has seen the search sections (live getter) |
| `fingerprint()` | `Promise<string>` | `extract:<txId>:<buildTime>` after open; equality-only by contract, the resolve guard's comparison value |

#### `genres` Namespace (census + postings, File 1)

| Method | Returns | Description |
|--------|---------|-------------|
| `wall()` | `Promise<GenresWall \| null>` | The full census wall, sorted by popularity desc with alphabetical ties; `partial` is always false, open failures throw |
| `wallSync()` | `GenresWall \| null` | Synchronous first paint from the localStorage census mirror; null = nothing valid held. Fresh mode never paints |
| `postings(genreKey)` | `Promise<GenreOrdinals \| null>` | Genre key → merged ascending rowids plus the Primary/Tagged tier partition; null = genre not in the directory |

#### `artists` Namespace (File 1 wall + File 3 counts)

| Method | Returns | Description |
|--------|---------|-------------|
| `count()` | `Promise<number \| null>` | The opened extract's artist count |
| `wallPage(index)` | `Promise<DirectoryArtist[] \| null>` | Fixed-size A–Z pages sliced from the in-memory decode; null past the end (hides Load-more) |
| `wallSync()` | `DirectoryArtist[] \| null` | The decoded wall synchronously; null until first decode, always null in fresh mode |
| `wallAll()` | `Promise<DirectoryArtist[] \| null>` | The whole wall; cached mode tries the persisted decode first (local data, no open wait) and warms the open in the background |
| `full(artist)` | `Promise<ArtistFullRecord \| null>` | ARTISTS_FULL point read: bio, socials, banner beyond the wall row. Null = nothing beyond the wall row; ANY throw means the same to callers |
| `page(artist)` | `Promise<DirectoryArtistData \| null>` | The artist's resolved track window; null = wall row and decoded records disagree on identity (logged loudly) |
| `generativePage(artist)` | `Promise<DirectoryArtistData \| null>` | The artist's File 3 rowid window. Throws the generative sentinel when File 3 is unpublished; null when the artist has no File 3 row (the app layer serves its local shard there) |
| `generativeCounts()` | `Promise<Map<string, number>>` | File 3's published per-artist track counts; empty when File 3 is unpublished |

#### `playlists` Namespace (File 2)

Every method throws the playlist sentinel when File 2 is unpublished. Strip rows are compact (`tracks` undefined): hydrate through `detail()`.

| Method | Returns | Description |
|--------|---------|-------------|
| `genrePlaylists(genreKey)` | `Promise<DirectoryPlaylistStripRow[] \| null>` | Genre/tag key → compact card rows; null = key not in the postings |
| `count()` | `Promise<number \| null>` | Served from the per-tx persisted count record without opening the extract; a cold device pays the first open, which persists the record |
| `strip(opts)` | `Promise<DirectoryPlaylistStripRow[] \| null>` | `{ offset, limit, order? }`; order `'recent'` = newest first (strip rowid order), `'name'` = alphabetical |
| `detail(ref, opts?)` | `Promise<DirectoryPlaylistRecord \| null>` | Identity chain `localUuid` → `txId` → `name` (first matching strip row wins); null = no row matches. The full record embeds its entries |
| `artistPlaylists(artist)` | `Promise<ArtistPlaylists \| null>` | Two rails kept separate: `direct` = playlist_artist match, `viaTracks` = embedded-entry match excluding direct |
| `trackPlaylists(identity)` | `Promise<TrackPlaylists \| null>` | `{ artistId, trackId }`; empty array = the track is in no directory playlist (not the same as null) |

#### `tracks` Namespace (File 1)

| Method | Returns | Description |
|--------|---------|-------------|
| `resolve(ordinals, fingerprint, onProgress?)` | `Promise<(DirectoryTrackRecord \| null)[] \| null>` | Input-order lossless records with null gaps; whole-call null = superseded fingerprint (empty input short-circuits first); `onProgress` fires per resolved track |
| `estimate(ordinals)` | `Promise<ResolveEstimate>` | Pre-flight resolve estimate under the current gap setting; no data fetches |
| `displayRecord()` | `Promise<DisplayRecord \| null>` | Always null: the trigram path replaced remote haystacks |
| `lookup(artistId, trackId)` | `Promise<{ rowid: number } \| null>` | Identity-pair lookup; null = not in the directory |
| `lookupById(trackId)` | `Promise<TrackLookupHit \| null>` | Bare-id lookup carrying the lossless record (the verification step) |
| `lookupByHashHex(keyHex)` | `Promise<TrackLookupHit \| null>` | 24-hex by-track key lookup (the permalink form) |

#### `search` Namespace

Null = the extract predates the search sections (`searchSupported` flips on their presence).

| Method | Returns | Description |
|--------|---------|-------------|
| `tracks(query, limit?)` | `Promise<DirectoryTrackSearchHit[] \| null>` | Ranked title hits: rowid + score + matched trigram count |
| `artists(query, limit?)` | `Promise<DirectoryArtistSearchHit[] \| null>` | Artist hits: the cooked display row + the contiguous track-rowid window for expansion |
| `playlists(query, limit?)` | `Promise<DirectoryPlaylistSearchHit[] \| null>` | Playlist hits: strip row + `via` (`'name'` = the playlist's own name matched, `'content'` = something inside it did) |

#### `download` Namespace

The sparse download store's surfaces: the held-% display, the download button, and its stop. `kind` is a `DirectoryKind` (`'main' \| 'playlist' \| 'generative'`).

| Method | Returns | Description |
|--------|---------|-------------|
| `status(kind)` | `Promise<DirectoryDownloadStatus>` | Coverage + fill-running state for one kind; zeros when the kind is unpublished or nothing is held |
| `start(kind, opts?)` | `Promise<boolean>` | The two-flank finish pass. False when a fill is already running or the kind is unpublished; transport failures THROW raw (abort errors match /abort/i, superseded stores throw `StoreGenerationError`) |
| `cancel(kind?)` | `void` | Abort the kind's running start, or every kind when omitted |
| `subscribe(fn)` | `() => void` | Pull-model listener: re-pull `status()` inside the callback; returns the unsubscribe |

#### `cache` Namespace

| Method | Returns | Description |
|--------|---------|-------------|
| `clear()` | `Promise<void>` | Wipe everything the package owns: the sparse store, the session read cache, and its derived caches |

### Reader Exports

*Location:* *[src/directory/reader/readMain.ts](../src/directory/reader/readMain.ts)*, *[src/directory/reader/readPlaylist.ts](../src/directory/reader/readPlaylist.ts)*, *[src/directory/reader/readGenerative.ts](../src/directory/reader/readGenerative.ts)*

One reader per directory kind, for hosts that need section-level access below the client's query namespaces. All three wrap the same raw range transport (see [Raw Transport and Activity Feed](#raw-transport-and-activity-feed)).

#### Main and Generative Readers

| Export | Returns | Description |
|--------|---------|-------------|
| `createMainExtractReader(options)` | `MainExtractReader` | Reader over the Track Directory (or any main-shaped extract) |
| `createGenerativeExtractReader(options)` | `MainExtractReader` | Same reader over the Generative Directory; options omit `kind`/`expectedKind` (`GenerativeExtractOptions`) |
| `ExtractReadError` | class | Reader-level framing/read failure |
| `FRESH_SPAN_MERGE_GAP_BYTES` | constant | The no-cache mode's span-merge gap (waste nothing); cached mode defaults to the wider gap that feeds the download store |
| `OpenedExtract`, `TrackCountInfo`, `FetchedSection`, `MainExtractOptions`, `MainExtractReader` | types | Shapes for the tables below |

#### MainExtractOptions

| Option | Type | Description |
|--------|------|-------------|
| `txId` | `string` | The extract transaction id (required) |
| `gatewayBase` | `string` | Indexed gateway base (required) |
| `freshGatewayBase` | `string` | Fresh-upload gateway base (required) |
| `publishedAt` | `number` | Publish timestamp driving the fresh-window rule |
| `gatewayOverride` | `'arweave' \| 'turbo'` | Pin every read to one gateway; disables the fresh-window rule and cross-gateway fallback |
| `expectedSize` | `number` | Expected total size; mismatch with the served size throws |
| `localBytes` | `Uint8Array` | The owner's locally built bytes; served chunks byte-verify against them |
| `sparseCache` | `SparseCacheHooks` | Sparse download store hooks (browse-is-download) |
| `spanMergeGapBytes` | `number` | Gap threshold for merging nearby rowids into one range GET |
| `useCache` | `boolean` | Session-cache reads (default true) |
| `packedMemoCapBytes` | `number` | Packed block session-memo byte cap (LRU eviction) |
| `kind` | `DirectoryKind` | Session-cache namespace, so main and playlist readers can run concurrently |
| `expectedKind` | `number` | Refuse txs whose header kind byte differs (a crossed tx fails honestly, never serves the wrong directory) |
| `fetchImpl`, `now` | injectables | Custom fetch and clock (tests) |

#### OpenedExtract

| Field | Description |
|-------|-------------|
| `header` | The APEX header |
| `chunk0` | The decoded chunk-0 |
| `census` | The decoded census rows (the genres wall's source) |
| `counts` | `TrackCountInfo`: `trackCount`, `artistCount`, `playlistCount`, `genreCount` |
| `size` | Total served size in bytes |
| `headVerified` | True when the head byte-verified against `localBytes` |
| `entry(tag)` | Section-table lookup by section tag |
| `attestation(tag)` | The section's attestation bytes |

#### MainExtractReader Methods

| Method | Returns | Description |
|--------|---------|-------------|
| `open()` | `Promise<OpenedExtract>` | Single-flight open: placement probe, chunk-0 attestation audit, section table |
| `readSectionRaw(tag)` | `Promise<FetchedSection>` | One section fetched, decompressed, attested (`bytesOnDisk`, `fromCache`, `ms`) |
| `getTrackByRowid(rowid)` | `Promise<Record<string, unknown>>` | One lossless track record |
| `resolveTrackRowids(rowids, onProgress?)` | `Promise<Record<string, unknown>[]>` | Lossless records in input rowid order |
| `lookupTrack(artistId, id)` | `Promise<{ rowid, record } \| null>` | Identity-pair lookup over the ID_DIRECTORY index (0x0004) |
| `lookupTrackById(id)` | `Promise<{ rowid, record } \| null>` | Bare-id lookup over the same index |
| `lookupTrackByHashHex(keyHex)` | `Promise<{ rowid, record } \| null>` | By-track key lookup over ID_DIRECTORY_BY_TRACK (0x000A), the permalink form |
| `getArtists()` | decoded artist rows | The full decoded artists wall |
| `getArtistFullRecord(artistIdx)` | `Promise<Record<string, unknown>>` | ARTISTS_FULL point read (bio, socials, banner beyond the wall row) |
| `getGenrePostings()` | decoded posting lists | All genre/tag posting lists (0x0007) |
| `getGenrePrimaryPostings()` | decoded posting lists \| null | The Primary-tier postings; null when the extract predates the section |
| `searchTracksRanked(query, limit, opts?)` | `Promise<Array<{ rowid, score, matched, record? }> \| null>` | Ranked title search; `resolveRecords: false` skips the record fetch; null when the extract predates the search sections |
| `searchArtistsRanked(query, limit)` | `Promise<Array<{ row, score, matched }> \| null>` | Ranked artist search with contiguous track-rowid windows |
| `estimateSpanRequests(rowids)` | `Promise<{ requests, bytes, firstSpanTracks }>` | Pre-flight resolve estimate from the held offsets table; no fetches |
| `fetchRange(start, endInclusive, opts?)` | `Promise<Uint8Array>` | One raw range read with progress/chunk streaming and an abort signal |
| `gateway`, `size`, `txId` | getters | The gateway currently ridden, served size, and pinned tx id |

#### Playlist Reader

| Export | Returns | Description |
|--------|---------|-------------|
| `createPlaylistExtractReader(options)` | `PlaylistExtractReader` | Reader over the Playlist Directory; options are the common subset (`PlaylistExtractOptions`: txId, both gateway bases, `publishedAt`, `gatewayOverride`, `sparseCache`, `useCache`, injectables) |
| `PlaylistExtractReadError` | class | Reader-level framing/read failure |
| `PLAYLIST_FP_PREFIX` | constant | Fingerprint source prefix (`'extract:'`); source-prefixed fingerprints self-partition local vs remote rows |
| `OpenedPlaylistExtract` | type | Header, chunk0, `mainTxId` (the cross-referenced File 1 build), counts, size, `fingerprint`, `entry(tag)`, `attestation(tag)` |

| Method | Returns | Description |
|--------|---------|-------------|
| `open()` | `Promise<OpenedPlaylistExtract>` | Single-flight open |
| `readSectionRaw(tag)` | `Promise<FetchedPlaylistSection>` | One section fetched and decompressed (attested) |
| `getPlaylistCount()` | `Promise<number>` | From the opened counts |
| `getStripPage(opts)` | `Promise<DirectoryPlaylistStripRow[]>` | `{ offset, limit, order? }`; `'name'` reads the name-order index, `'recent'` is rowid paging |
| `getPlaylistDetail(ref, opts?)` | `Promise<DirectoryPlaylistRecord \| null>` | FULL point fetch by identity chain; null = no strip row matches |
| `getPlaylistFullByRowid(rowid, opts?)` | `Promise<Record<string, unknown>>` | The packed point fetch by strip rowid (demo + rehydration tooling) |
| `getGenrePlaylists(genreKey)` | `Promise<DirectoryPlaylistStripRow[] \| null>` | Genre/tag key → compact card rows; null = key not in the postings |
| `getArtistPlaylists(artist)` | `Promise<{ fingerprint, direct, viaTracks }>` | The two artist rails, `viaTracks` excluding `direct` |
| `getTrackPlaylistRowids(artistId, trackId)` | `Promise<number[] \| null>` | The track-playlists posting (0x0107), ascending rowids; web2 entries key on their platform identity |
| `getTrackPlaylists(identity)` | `Promise<{ fingerprint, playlists }>` | The posting resolved to compact card rows; empty array (not null) = the track is in no directory playlist |
| `searchPlaylistsRanked(query, limit)` | `Promise<Array<{ row, rowid, score, via, matched }> \| null>` | Trigram playlist search: name/curator matches tier above embedded-entry matches; null when the extract predates the section |
| `rowsByRowids(rowids)` | `Promise<(DirectoryPlaylistStripRow \| null)[]>` | Compact rows aligned with the input so callers can zip scores back positionally |
| `getPlaylistFingerprints()` | per-rowid fingerprint rows | The 0x0102 section: published-vs-local drift checks and the track count column |
| `getNameOrder()` | `Promise<number[]>` | The decoded name-order index (0x0106) as raw rowids |
| `getGenreKeyInventory()`, `getArtistRailInventory()` | inventories | Key/count inventories for demo and tooling |
| `fetchRange(start, endInclusive, opts?)` | `Promise<Uint8Array>` | One raw range read (the download fill rides this) |
| `gateway`, `size`, `txId` | getters | As on the main reader |

### Raw Transport and Activity Feed

*Location:* *[src/directory/reader/rawClient.ts](../src/directory/reader/rawClient.ts)*

The shared byte-range transport under all three readers. The factory itself is internal; `RawClient` is the exported type.

| Export | Type | Description |
|--------|------|-------------|
| `RawRangeError` | class | Raw range read failure (deadline, non-206, wrong delivery) |
| `subscribeRawActivity(fn)` | `() => void` | Subscribe to completed raw reads; returns the unsubscribe |
| `RawActivityEvent` | type | `{ gateway, kind, start, end, bytes, ms }`; kind is `'placement'`, `'range'`, or `'stall'` |
| `RANGE_DEADLINE_MS` | constant | The range-read stall deadline |
| `PROBE_DEADLINE_MS` | constant | The placement probe's stall deadline (fails over fast instead of holding cold starts) |
| `RawClientOptions`, `RawClient`, `Placement`, `SparseCacheHooks` | types | Transport options (txId, gateway bases, `publishedAt`, `gatewayOverride`, `noPlacementCache`, `sparseCache`, injectables), the client type, the `{ txStart, size }` placement, and the download-store hooks |

### Reader-Level Search

*Location:* *[src/directory/reader/search.ts](../src/directory/reader/search.ts)*

Trigram ranking over a decoded trigram search section (0x0005 for tracks/artists, 0x0108 for playlists). The client's `search` namespace rides this; exported for hosts working below the client.

| Function | Returns | Description |
|----------|---------|-------------|
| `openSearchIndex(body, aDocCount, bDocCount)` | `SearchIndex` | Decode the section header; doc counts come from the opened extract's counts (a = tracks, b = artists) |
| `rankedQuery(index, query, ns)` | `RankedHit[]` | Ranked hits in one namespace (`'a'` \| `'b'`) |

`RankedHit` carries `value` (the rowid/ordinal in the caller's space), `score` (length-normalized matched fraction with a contiguous-run factor), `matched`, and `run` (the longest consecutive run of matched query-trigram positions: a run of `matched` means the query matched as one contiguous phrase).

### Sparse Download Store

*Location:* *[src/directory/reader/downloadStore.ts](../src/directory/reader/downloadStore.ts)*

The browse-is-download persistence layer: a per-kind grid of held blocks (`EXTRACT_BLOCK_BYTES`) over each published extract. `kind` is a `DirectoryKind` throughout.

| Function | Returns | Description |
|----------|---------|-------------|
| `totalBlockCount(size)` | `number` | Blocks in a file of `size` bytes |
| `blockLength(index, size)` | `number` | One block's byte length (the tail block is short) |
| `getCoverage(kind, txId, size)` | `Promise<{ heldBytes, totalBytes, percent, heldCount, totalCount, complete }>` | The held-% display's inputs |
| `initIndex(kind, txId, size, meta?)` | `Promise<void>` | Stamp the store's size and generation (`extractVersion`, `buildTime`) |
| `readCachedRange(kind, txId, start, endInclusive)` | `Promise<Uint8Array \| null>` | The whole range from held blocks, or null |
| `writeCachedRange(kind, txId, start, bytes, size, meta?)` | `Promise<string \| null>` | Land fetched bytes (complete grid blocks kept); returns the store generation |
| `storedSizeFor(kind, txId)` | `Promise<number>` | The published size when any blocks are held, else 0 (the offline fallback for placement) |
| `largestHeldRun(kind, txId, size)` | `Promise<{ startBlock, endBlockExclusive }>` | The contiguous held run the fill flanks grow outward from |
| `fillFromSparse(kind, txId, size, fetchRange, opts?)` | `Promise<void>` | The two-flank finish pass (`'flank-1'`/`'flank-2'` progress, abort signal); segmented flanks skip already-held segments so a retry continues |
| `isFillRunning(kind?)` | `boolean` | True while a fill runs (one kind, or any) |
| `clearAll(kind?)` | `Promise<void>` | Wipe one kind's store, or everything when omitted |
| `subscribeDownloadStore(fn)` | `() => void` | Change listener (the client's `download.subscribe` rides this) |
| `StoreGenerationError` | class | Thrown by reads against a superseded store generation |
| `EXTRACT_BLOCK_BYTES` | constant | The grid block size |

### Census Mirror

*Location:* *[src/directory/query/mirrors.ts](../src/directory/query/mirrors.ts)*

| Function | Returns | Description |
|----------|---------|-------------|
| `readCensusMirrorSync(noCache)` | `CensusSnapshotMirror \| null` | Synchronous first-paint genres wall from localStorage; refuses a superseded extract's snapshot; always null in fresh mode |

`CensusSnapshotMirror` carries `version`, `txId`, `buildTime`, `saved_at`, and `genres`.

### Query Utilities

*Location:* *[src/directory/codec/keys.ts](../src/directory/codec/keys.ts)*, *[src/directory/codec/normalize.ts](../src/directory/codec/normalize.ts)*, *[src/directory/codec/varint.ts](../src/directory/codec/varint.ts)*, *[src/directory/codec/merkle.ts](../src/directory/codec/merkle.ts)*

| Function | Returns | Description |
|----------|---------|-------------|
| `truncateSha256Key(artistId, trackId)` | `Promise<Uint8Array>` | First 12 bytes of SHA-256 over `artistId:String(trackId)`, the 0x0004 index key |
| `truncateSha256TrackKey(trackId)` | `Promise<Uint8Array>` | First 12 bytes of SHA-256 over the bare track id, the by-track index key |
| `trackKeyHex(trackId)` | `Promise<string>` | The by-track key as 24 hex chars, the `/track/dir` permalink form |
| `sha256Bytes(input)` | `Promise<Uint8Array>` | SHA-256 over bytes |
| `normalizeSearchText(raw)` | `string` | The search normalization (lowercase, strip punctuation/diacritics) |
| `searchTrigrams(raw)` | `string[]` | The query's trigrams after normalization |
| `encodeDeltaVarints(ascending)` | `Uint8Array` | Posting-list wire encoding |
| `decodeDeltaVarints(count, bytes, pos)` | `{ rowids: Uint32Array, nextPos }` | The inverse |

### Sentinels

*Location:* *[src/directory/errors.ts](../src/directory/errors.ts)*

The unavailable-surface contract is MESSAGE equality: consumers match `err instanceof Error && err.message === SENTINEL` against the exact strings below (equality only, never parse, never substring). The sentinel fires ONLY when nothing is published for the kind; every other failure propagates raw and must stay visible.

| Export | Value | Description |
|--------|-------|-------------|
| `EXTRACT_UNAVAILABLE` | `'extract-unavailable'` | Main (File 1) sentinel |
| `PLAYLIST_EXTRACT_UNAVAILABLE` | `'playlist-extract-unavailable'` | Playlist (File 2) sentinel |
| `GENERATIVE_EXTRACT_UNAVAILABLE` | `'generative-extract-unavailable'` | Generative (File 3) sentinel |
| `DirectoryUnavailableError(kind)` | class | Thrown for the unpublished case only; `.message` IS the sentinel string, `kind` and `reason` ride along as metadata |
| `DirectoryKind` | `'main' \| 'playlist' \| 'generative'` | Which directory a surface belongs to |
| `DirectoryUnavailableReason` | `'unpublished'` | The only reason today |

### Pins and Gateway Defaults

*Location:* *[src/directory/pins.ts](../src/directory/pins.ts)*

| Export | Type | Description |
|--------|------|-------------|
| `DEFAULT_DIRECTORY_TX_IDS` | `Readonly<DirectoryTxIds>` | The three published extracts this package version reads (`main`, `playlist`, `generative`). Hard-coded BY DESIGN: a tag-based "find the newest" query would let any uploader's tx masquerade as the directory, so the release is the trust anchor; point a client at your own publishes via `txIds` + `publishedAt` |
| `DEFAULT_DIRECTORY_PUBLISHED_AT` | `number` | Publish timestamp (unix ms) of the pinned batch; the fresh-window rule's input. Bump alongside the tx ids on republish |
| `DEFAULT_DIRECTORY_EXTRACT_VERSION` | `number` | The pinned batch's extract format version; stamped into the sparse download store so older-format stores are swept on republish |
| `DEFAULT_DIRECTORY_GATEWAYS` | `Readonly<DirectoryGateways>` | Both gateway bases (`base`, `freshBase`); the fresh-window rule picks which one serves a read |

---

## Style Guide

Documentation Style Guide for DATA_ENGINE_REFERENCE.md: This API reference prioritizes efficiency over exhaustiveness by organizing content into navigable sections (Quick Export Reference → Data Types → Core Modules → Specialized Systems). Key conventions: (1) Location links using italicized `src/path/file.ts` format for all major definitions; (2) "Also known as" aliases in italics for discoverability under alternate search terms; (3) Structured tables for properties, methods, and options rather than copying raw TypeScript interfaces; (4) Cross-references to related docs (SPEC.md, USAGE_IN_OTHER_PROJECTS.md, specialized guides) rather than duplicating content; (5) Method reference tables with "Returns" and "Description" columns for APIs; (6) No code examples or implementation code blocks—usage examples belong in USAGE_IN_OTHER_PROJECTS.md, algorithm details belong in specialized guides like AUDIO_ANALYSIS.md. The goal is a scannable reference that directs readers to source files for complete implementations while providing sufficient context for most queries. (7) **No hardcoded numeric or string values**—do not duplicate magic numbers, thresholds, defaults, or counts from source code (e.g., `timeout: 5000`, `maxRetries: 3`, `bpmRange: 60-200`). These drift silently from source. Describe what the value controls and let readers follow the location link. TypeScript type signatures, union types (e.g., `'standard' | 'uncapped'`), property names, and enum member names shown in table columns are fine—those define API shape, not runtime values.

---

## Cross-References

- For usage examples, see [USAGE_IN_OTHER_PROJECTS.md](USAGE_IN_OTHER_PROJECTS.md)
- For equipment system guide, see [features/EQUIPMENT_SYSTEM.md](features/game/EQUIPMENT_SYSTEM.md)
- For prerequisites guide, see [features/PREREQUISITES.md](features/game/PREREQUISITES.md)
- For custom content guide, see [features/CUSTOM_CONTENT.md](features/game/CUSTOM_CONTENT.md)
- For extensibility guide, see [features/EXTENSIBILITY_GUIDE.md](features/game/EXTENSIBILITY_GUIDE.md)
- For XP and stat system guide, see [features/XP_AND_STATS.md](features/game/XP_AND_STATS.md)
- For combat system guide, see [features/COMBAT_SYSTEM.md](features/game/COMBAT_SYSTEM.md)
- For IRL sensors guide, see [features/IRL_SENSORS.md](features/game/IRL_SENSORS.md)
- For rolls and seeds guide, see [features/ROLLS_AND_SEEDS.md](features/game/ROLLS_AND_SEEDS.md)
- For playlist parsing and mix selection guide, see [features/PLAYLIST_PARSING.md](features/core/PLAYLIST_PARSING.md)
- For gateway resolution guide, see [features/GATEWAY_RESOLUTION.md](features/core/GATEWAY_RESOLUTION.md)
