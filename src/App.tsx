import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BoatModal } from './components/BoatModal';
import { ChatBox } from './components/ChatBox';
import { DinoModal } from './components/DinoModal';
import { DungeonModal } from './components/DungeonModal';
import { Hotbar } from './components/Hotbar';
import { HUD } from './components/HUD';
import { InventoryModal } from './components/InventoryModal';
import { LobbyModal } from './components/LobbyModal';
import { MobileControls } from './components/MobileControls';
import { ObeliskModal } from './components/ObeliskModal';
import { SettingsModal } from './components/SettingsModal';
import { StartMenu } from './components/StartMenu';
import { StationModal } from './components/StationModal';
import { SupplyDropModal } from './components/SupplyDropModal';
import { TamedDinosModal } from './components/TamedDinosModal';
import { WorldMapModal } from './components/WorldMapModal';
import { Engine } from './game/Engine';
import { InputManager } from './game/InputManager';
import { useGameStore } from './store/gameStore';
import { BossId, CoopStartMode, FollowDistanceMode, TamedBehavior } from './types/game';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const [inputManager, setInputManager] = useState<InputManager | null>(null);
  const [hasTouch, setHasTouch] = useState<boolean>(detectTouchDevice);
  const [isNarrowViewport, setIsNarrowViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 920 : false
  );
  const [inventoryInitialTab, setInventoryInitialTab] = useState<
    'inventory' | 'crafting' | 'engrams' | 'dinodex'
  >('inventory');

  const screen = useGameStore((s) => s.screen);
  const controlMode = useGameStore((s) => s.settings.controlMode);
  const isInventoryOpen = useGameStore((s) => s.isInventoryOpen);
  const isWorldMapOpen = useGameStore((s) => s.isWorldMapOpen);
  const isTamedDinosOpen = useGameStore((s) => s.isTamedDinosOpen);
  const isSettingsOpen = useGameStore((s) => s.isSettingsOpen);
  const isLobbyOpen = useGameStore((s) => s.isLobbyOpen);
  const activeDinoSnapshot = useGameStore((s) => s.activeDinoSnapshot);
  const activeStationSnapshot = useGameStore((s) => s.activeStationSnapshot);
  const activeBoatSnapshot = useGameStore((s) => s.activeBoatSnapshot);
  const activeSupplyDropSnapshot = useGameStore((s) => s.activeSupplyDropSnapshot);
  const activeObeliskSnapshot = useGameStore((s) => s.activeObeliskSnapshot);
  const activeDungeonSnapshot = useGameStore((s) => s.activeDungeonSnapshot);
  const startGame = useGameStore((s) => s.startGame);
  const returnToMenu = useGameStore((s) => s.returnToMenu);
  const setInventoryOpen = useGameStore((s) => s.setInventoryOpen);
  const setWorldMapOpen = useGameStore((s) => s.setWorldMapOpen);
  const setTamedDinosOpen = useGameStore((s) => s.setTamedDinosOpen);
  const setSettingsOpen = useGameStore((s) => s.setSettingsOpen);
  const setLobbyOpen = useGameStore((s) => s.setLobbyOpen);
  const setMultiplayerState = useGameStore((s) => s.setMultiplayerState);
  const closeDinoModal = useGameStore((s) => s.closeDinoModal);
  const closeStationModal = useGameStore((s) => s.closeStationModal);
  const closeBoatModal = useGameStore((s) => s.closeBoatModal);
  const closeSupplyDropModal = useGameStore((s) => s.closeSupplyDropModal);
  const closeObeliskModal = useGameStore((s) => s.closeObeliskModal);
  const closeDungeonModal = useGameStore((s) => s.closeDungeonModal);

  useEffect(() => {
    const onResize = () => {
      setHasTouch(detectTouchDevice());
      setIsNarrowViewport(window.innerWidth < 920);
    };
    const blockGesture = (e: Event) => e.preventDefault();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.removeEventListener('gesturestart', blockGesture);
      document.removeEventListener('gesturechange', blockGesture);
    };
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const engine = new Engine(container);
    engineRef.current = engine;
    setInputManager(engine.input);

    return () => {
      engine.dispose();
      engineRef.current = null;
      setInputManager(null);
    };
  }, []);

  const isMobileMode = useMemo(() => {
    if (controlMode === 'mobile') return true;
    if (controlMode === 'pc') return false;
    return hasTouch;
  }, [controlMode, hasTouch]);

  const isCompactMobile = useMemo(() => {
    if (controlMode === 'pc') return false;
    return isMobileMode || isNarrowViewport;
  }, [controlMode, isMobileMode, isNarrowViewport]);

  const handleContinueGame = () => {
    engineRef.current?.loadSavedGame();
    startGame();
    if (!isMobileMode) {
      engineRef.current?.input.requestPointerLock();
    }
  };

  const handleNewGame = () => {
    engineRef.current?.startNewGameSession();
    startGame();
    if (!isMobileMode) {
      engineRef.current?.input.requestPointerLock();
    }
  };

  const handleEnterCoopWorld = () => {
    setLobbyOpen(false);
    startGame();
    if (!isMobileMode) {
      engineRef.current?.input.requestPointerLock();
    }
  };

  const handleOpenLobby = () => {
    engineRef.current?.input.exitPointerLock();
    engineRef.current?.input.reset();
    setLobbyOpen(true);
  };

  const handleHostRoom = async (playerName: string, mode: CoopStartMode) => {
    if (!engineRef.current) return;
    await engineRef.current.hostCoopRoom(playerName, mode);
  };

  const handleJoinRoom = async (roomCode: string, playerName: string, mode: CoopStartMode) => {
    if (!engineRef.current) return;
    await engineRef.current.joinCoopRoom(roomCode, playerName, mode);
    setLobbyOpen(false);
    startGame();
  };

  const handleLeaveRoom = () => {
    engineRef.current?.leaveCoopRoom();
  };

  const handleSendChat = (text: string) => {
    engineRef.current?.sendChatMessage(text);
  };

  const handleSavePersonalAndReturn = () => {
    engineRef.current?.savePersonalInventoryAndReturn();
  };

  const handleDismissHostDisconnect = () => {
    setMultiplayerState({ mpHostDisconnected: false });
  };

  const handleOpenSettings = () => {
    engineRef.current?.input.exitPointerLock();
    engineRef.current?.input.reset();
    setSettingsOpen(true);
  };

  const handleSaveNow = () => {
    const state = useGameStore.getState();
    if (state.mpRole !== 'solo' || state.isFreshCoopSession) {
      engineRef.current?.saveCoopProgressToLocal(true);
    } else {
      engineRef.current?.saveGameNow(false);
    }
  };

  const handleExportSave = () => {
    engineRef.current?.exportSaveJson();
  };

  const handleImportSave = (jsonText: string) => {
    if (!engineRef.current) {
      return { ok: false as const, error: 'Động cơ game chưa sẵn sàng.' };
    }
    return engineRef.current.importSaveJson(jsonText);
  };

  const handleReturnToMenu = () => {
    const state = useGameStore.getState();
    if (!state.isFreshCoopSession) {
      if (engineRef.current?.multiplayer.isClient()) {
        engineRef.current.saveCoopProgressToLocal(false);
      } else {
        engineRef.current?.saveGameNow(false);
      }
    }
    engineRef.current?.input.exitPointerLock();
    engineRef.current?.input.reset();
    setSettingsOpen(false);
    returnToMenu();
  };

  const handleToggleInventory = () => {
    const willOpen = !isInventoryOpen;
    if (willOpen) {
      setInventoryInitialTab('inventory');
      engineRef.current?.input.exitPointerLock();
      engineRef.current?.input.reset();
    }
    setInventoryOpen(willOpen);
  };

  const handleToggleWorldMap = () => {
    const willOpen = !isWorldMapOpen;
    if (willOpen) {
      engineRef.current?.input.exitPointerLock();
      engineRef.current?.input.reset();
    }
    setWorldMapOpen(willOpen);
  };

  const handleToggleTamedDinos = () => {
    const willOpen = !isTamedDinosOpen;
    if (willOpen) {
      engineRef.current?.input.exitPointerLock();
      engineRef.current?.input.reset();
    }
    setTamedDinosOpen(willOpen);
  };

  const handleOpenDinoModal = () => {
    engineRef.current?.openInteractableDinoModal();
  };

  const handleInteractBuilding = () => {
    engineRef.current?.interactNearestBuilding();
  };

  const handleDismantleBuilding = () => {
    engineRef.current?.dismantleNearestBuilding();
  };

  const handleRotateBuilding = () => {
    engineRef.current?.rotateGhostBuilding();
  };

  const handleDriveBoat = (boatId: string) => {
    engineRef.current?.driveBoat(boatId);
  };

  const handleExitBoat = () => {
    engineRef.current?.exitBoat();
  };

  const handleOpenBoatModal = () => {
    engineRef.current?.openNearestBoatModal();
  };

  const handleRecoverBoat = (boatId: string) => {
    engineRef.current?.recoverBoat(boatId);
  };

  const handleToggleBoatHeadlight = (boatId: string) => {
    engineRef.current?.toggleBoatHeadlight(boatId);
  };

  const handleTransferToBoat = (boatId: string, playerItemUid: string, amount?: number) => {
    engineRef.current?.boats.transferToBoat(boatId, playerItemUid, amount);
  };

  const handleTransferFromBoat = (boatId: string, boatItemUid: string, amount?: number) => {
    engineRef.current?.boats.transferFromBoat(boatId, boatItemUid, amount);
  };

  const handleTakeAllFromBoat = (boatId: string) => {
    engineRef.current?.boats.takeAllFromBoat(boatId);
  };

  const handleOpenSupplyDrop = () => {
    engineRef.current?.openNearestSupplyDropModal();
  };

  const handleTakeSupplyDropItem = (dropId: string, itemUid: string) => {
    engineRef.current?.takeSupplyDropItem(dropId, itemUid);
  };

  const handleTakeAllSupplyDropItems = (dropId: string) => {
    engineRef.current?.takeAllSupplyDropItems(dropId);
  };

  const handleOpenObelisk = () => {
    engineRef.current?.openNearestObeliskModal();
  };

  const handleSummonBoss = (
    obeliskId: string,
    bossId: BossId
  ): { ok: true } | { ok: false; error: string } => {
    if (!engineRef.current) {
      return { ok: false, error: 'Động cơ game chưa sẵn sàng.' };
    }
    return engineRef.current.summonBossAtObelisk(obeliskId, bossId);
  };

  const handleRetreatBoss = () => {
    engineRef.current?.retreatBossFight();
  };

  const handleOpenDungeon = () => {
    engineRef.current?.openNearestDungeonModal();
  };

  const handleEnterDungeon = (
    dungeonId: string
  ): { ok: true } | { ok: false; error: string } => {
    if (!engineRef.current) {
      return { ok: false, error: 'Động cơ game chưa sẵn sàng.' };
    }
    return engineRef.current.enterDungeon(dungeonId);
  };

  const handleRetreatDungeon = () => {
    engineRef.current?.retreatDungeon();
  };

  const handleToggleStationFire = (buildingId: string) => {
    engineRef.current?.buildings.toggleStationFire(buildingId);
  };

  const handleTransferToStation = (buildingId: string, playerItemUid: string, amount?: number) => {
    engineRef.current?.buildings.transferToStation(buildingId, playerItemUid, amount);
  };

  const handleTransferFromStation = (
    buildingId: string,
    stationItemUid: string,
    amount?: number
  ) => {
    engineRef.current?.buildings.transferFromStation(buildingId, stationItemUid, amount);
  };

  const handleTakeStationOutputs = (buildingId: string) => {
    engineRef.current?.buildings.takeAllOutputsFromStation(buildingId);
  };

  const handleSetRespawnBed = (buildingId: string) => {
    engineRef.current?.buildings.setRespawnBed(buildingId);
  };

  const handleOpenCraftingFromStation = () => {
    closeStationModal();
    setInventoryInitialTab('crafting');
    setInventoryOpen(true);
  };

  const handleCraftAtStation = (buildingId: string, recipeId: string, count: number) => {
    engineRef.current?.buildings.craftItemBatchAtStation(recipeId, count, buildingId);
  };

  const handleDismantleStationById = (buildingId: string) => {
    engineRef.current?.buildings.dismantleBuilding(buildingId);
  };

  const handleDismantleTrap = () => {
    engineRef.current?.dismantleNearestTrap();
  };

  const handleCollectPoop = () => {
    engineRef.current?.collectNearestPoop();
  };

  const handleCookCampfire = () => {
    engineRef.current?.cookAtNearestCampfire();
  };

  const handleCaptureCryopod = () => {
    engineRef.current?.captureInteractableDinoInCryopod();
  };

  const handleCaptureDinoById = (dinoId: string) => {
    engineRef.current?.dinos.captureDinoInCryopod(dinoId);
  };

  const handleFeedTame = (dinoId: string, count = 1) => {
    engineRef.current?.dinos.feedUnconsciousDino(dinoId, count);
  };

  const handleFeedPassive = (dinoId: string) => {
    engineRef.current?.dinos.feedPassiveDino(dinoId);
  };

  const handleApplySoothingBalm = (dinoId: string) => {
    engineRef.current?.dinos.applySoothingBalm(dinoId);
  };

  const handleUseSoothingBalmInteractable = () => {
    engineRef.current?.applySoothingBalmToInteractable();
  };

  const handleFeedPassiveInteractable = () => {
    engineRef.current?.feedPassiveInteractable();
  };

  const handleForceNarco = (dinoId: string, count = 1) => {
    engineRef.current?.dinos.forceFeedNarcoberry(dinoId, count);
  };

  const handleForceNarcotic = (dinoId: string, count = 1) => {
    engineRef.current?.dinos.forceFeedNarcotic(dinoId, count);
  };

  const handleFeedHeal = (dinoId: string, count = 1) => {
    engineRef.current?.dinos.feedTamedDino(dinoId, count);
  };

  const handleSetBehavior = (dinoId: string, mode: TamedBehavior) => {
    engineRef.current?.dinos.setTamedBehavior(dinoId, mode);
  };

  const handleSetFollowDistance = (dinoId: string, distance: FollowDistanceMode) => {
    engineRef.current?.dinos.setFollowDistance(dinoId, distance);
  };

  const handleToggleAutoForaging = (dinoId: string, enabled: boolean) => {
    engineRef.current?.dinos.setAutoForaging(dinoId, enabled);
  };

  const handleEquipSaddle = (dinoId: string) => {
    engineRef.current?.dinos.equipSaddle(dinoId);
  };

  const handleMountDino = (dinoId: string) => {
    engineRef.current?.mountDino(dinoId);
  };

  const handleDismountDino = () => {
    engineRef.current?.dismountDino();
  };

  const handleEquipShoulder = (dinoId: string) => {
    engineRef.current?.dinos.equipShoulderPet(dinoId);
  };

  const handleReleaseShoulder = () => {
    engineRef.current?.releaseShoulderPet();
  };

  const handleToggleCarry = () => {
    engineRef.current?.toggleCarry();
  };

  const handleUseSkill = () => {
    engineRef.current?.triggerMountSkill();
  };

  const handleTransferToDino = (dinoId: string, playerItemUid: string) => {
    engineRef.current?.dinos.transferToDino(dinoId, playerItemUid);
  };

  const handleTransferFromDino = (dinoId: string, dinoItemUid: string) => {
    engineRef.current?.dinos.transferFromDino(dinoId, dinoItemUid);
  };

  const handleTransferAllFromDino = (dinoId: string) => {
    engineRef.current?.dinos.transferAllFromDino(dinoId);
  };

  const handleUnclaimDino = (dinoId: string) => {
    engineRef.current?.unclaimDino(dinoId);
  };

  const handleClaimDino = (dinoId: string) => {
    engineRef.current?.claimUnclaimedDino(dinoId);
  };

  const handleReleaseToWild = (dinoId: string) => {
    engineRef.current?.releaseUnclaimedToWild(dinoId);
  };

  const handleSetAllBehavior = (mode: TamedBehavior) => {
    engineRef.current?.setAllTamedBehavior(mode);
  };

  const handlePingDino = (dinoId: string) => {
    engineRef.current?.pingTamedDino(dinoId);
  };

  const handleRecallDino = (dinoId: string) => {
    engineRef.current?.recallTamedDino(dinoId);
  };

  const handleOpenDinoModalById = (dinoId: string) => {
    engineRef.current?.openDinoModalById(dinoId);
  };

  const handleRequestLock = () => {
    engineRef.current?.input.requestPointerLock();
  };

  return (
    <main
      className="relative h-[100dvh] w-screen overflow-hidden bg-slate-950 touch-none select-none"
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Khung chứa Canvas 3D Three.js */}
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full touch-none"
      />

      {screen === 'menu' && (
        <StartMenu
          onContinue={handleContinueGame}
          onNewGame={handleNewGame}
          onOpenLobby={handleOpenLobby}
        />
      )}

      {screen === 'playing' && (
        <>
          <HUD
            isMobileMode={isMobileMode}
            isCompactMobile={isCompactMobile}
            onOpenMenu={handleOpenSettings}
            onOpenLobby={handleOpenLobby}
            onSavePersonalAndReturn={handleSavePersonalAndReturn}
            onDismissHostDisconnect={handleDismissHostDisconnect}
            onToggleInventory={handleToggleInventory}
            onToggleTamedDinos={handleToggleTamedDinos}
            onToggleWorldMap={handleToggleWorldMap}
            onOpenDinoModal={handleOpenDinoModal}
            onUseSoothingBalm={handleUseSoothingBalmInteractable}
            onFeedPassiveInteractable={handleFeedPassiveInteractable}
            onCaptureCryopod={handleCaptureCryopod}
            onInteractBuilding={handleInteractBuilding}
            onDismantleBuilding={handleDismantleBuilding}
            onDriveBoat={handleDriveBoat}
            onOpenBoatModal={handleOpenBoatModal}
            onRecoverBoat={handleRecoverBoat}
            onOpenSupplyDrop={handleOpenSupplyDrop}
            onOpenObelisk={handleOpenObelisk}
            onRetreatBoss={handleRetreatBoss}
            onOpenDungeon={handleOpenDungeon}
            onRetreatDungeon={handleRetreatDungeon}
            onCookCampfire={handleCookCampfire}
            onCollectPoop={handleCollectPoop}
            onDismantleTrap={handleDismantleTrap}
            onReleaseShoulderPet={handleReleaseShoulder}
            onRequestLock={handleRequestLock}
          />
          <ChatBox
            isMobileMode={isMobileMode}
            isCompactMobile={isCompactMobile}
            onSendChat={handleSendChat}
          />
          <Hotbar
            isCompactMobile={isCompactMobile}
            onDismount={handleDismountDino}
            onExitBoat={handleExitBoat}
            onToggleBoatHeadlight={handleToggleBoatHeadlight}
            onToggleCarry={handleToggleCarry}
            onUseSkill={handleUseSkill}
          />
          {isMobileMode && (
            <MobileControls
              input={inputManager}
              onOpenDinoModal={handleOpenDinoModal}
              onUseSoothingBalm={handleUseSoothingBalmInteractable}
              onFeedPassiveInteractable={handleFeedPassiveInteractable}
              onCaptureCryopod={handleCaptureCryopod}
              onInteractBuilding={handleInteractBuilding}
              onDismantleBuilding={handleDismantleBuilding}
              onRotateBuilding={handleRotateBuilding}
              onOpenBoatModal={handleOpenBoatModal}
              onExitBoat={handleExitBoat}
              onToggleBoatHeadlight={handleToggleBoatHeadlight}
              onOpenSupplyDrop={handleOpenSupplyDrop}
              onOpenObelisk={handleOpenObelisk}
              onOpenDungeon={handleOpenDungeon}
              onCookCampfire={handleCookCampfire}
              onCollectPoop={handleCollectPoop}
              onDismantleTrap={handleDismantleTrap}
              onDismount={handleDismountDino}
              onToggleCarry={handleToggleCarry}
              onUseSkill={handleUseSkill}
            />
          )}
          {isInventoryOpen && (
            <InventoryModal
              initialTab={inventoryInitialTab}
              onClose={() => setInventoryOpen(false)}
            />
          )}
          {isWorldMapOpen && (
            <WorldMapModal onClose={() => setWorldMapOpen(false)} />
          )}
          {isTamedDinosOpen && (
            <TamedDinosModal
              onClose={() => setTamedDinosOpen(false)}
              onSetAllBehavior={handleSetAllBehavior}
              onSetBehavior={handleSetBehavior}
              onToggleAutoForaging={handleToggleAutoForaging}
              onPingDino={handlePingDino}
              onRecallDino={handleRecallDino}
              onOpenDinoModal={handleOpenDinoModalById}
              onUnclaimDino={handleUnclaimDino}
            />
          )}
          {isSettingsOpen && (
            <SettingsModal
              onClose={() => setSettingsOpen(false)}
              onSaveNow={handleSaveNow}
              onExportSave={handleExportSave}
              onImportSave={handleImportSave}
              onOpenLobby={handleOpenLobby}
              onReturnToMenu={handleReturnToMenu}
            />
          )}
          {activeBoatSnapshot && (
            <BoatModal
              boat={activeBoatSnapshot}
              onClose={closeBoatModal}
              onDriveBoat={handleDriveBoat}
              onRecoverBoat={handleRecoverBoat}
              onToggleHeadlight={handleToggleBoatHeadlight}
              onTransferToBoat={handleTransferToBoat}
              onTransferFromBoat={handleTransferFromBoat}
              onTakeAllFromBoat={handleTakeAllFromBoat}
            />
          )}
          {activeSupplyDropSnapshot && (
            <SupplyDropModal
              drop={activeSupplyDropSnapshot}
              onClose={closeSupplyDropModal}
              onTakeItem={handleTakeSupplyDropItem}
              onTakeAll={handleTakeAllSupplyDropItems}
            />
          )}
          {activeObeliskSnapshot && (
            <ObeliskModal
              obelisk={activeObeliskSnapshot}
              onClose={closeObeliskModal}
              onSummonBoss={handleSummonBoss}
            />
          )}
          {activeDungeonSnapshot && (
            <DungeonModal
              dungeon={activeDungeonSnapshot}
              onClose={closeDungeonModal}
              onEnterDungeon={handleEnterDungeon}
            />
          )}
          {activeStationSnapshot && (
            <StationModal
              station={activeStationSnapshot}
              onClose={closeStationModal}
              onToggleFire={handleToggleStationFire}
              onTransferToStation={handleTransferToStation}
              onTransferFromStation={handleTransferFromStation}
              onTakeOutputs={handleTakeStationOutputs}
              onSetRespawnBed={handleSetRespawnBed}
              onOpenCrafting={handleOpenCraftingFromStation}
              onCraftAtStation={handleCraftAtStation}
              onDismantle={handleDismantleStationById}
            />
          )}
          {activeDinoSnapshot && (
            <DinoModal
              dino={activeDinoSnapshot}
              onClose={closeDinoModal}
              onFeedTame={handleFeedTame}
              onFeedPassive={handleFeedPassive}
              onApplySoothingBalm={handleApplySoothingBalm}
              onForceNarco={handleForceNarco}
              onForceNarcotic={handleForceNarcotic}
              onFeedHeal={handleFeedHeal}
              onSetBehavior={handleSetBehavior}
              onSetFollowDistance={handleSetFollowDistance}
              onToggleAutoForaging={handleToggleAutoForaging}
              onEquipSaddle={handleEquipSaddle}
              onMount={handleMountDino}
              onEquipShoulder={handleEquipShoulder}
              onCaptureCryopod={handleCaptureDinoById}
              onTransferToDino={handleTransferToDino}
              onTransferFromDino={handleTransferFromDino}
              onTransferAllFromDino={handleTransferAllFromDino}
              onUnclaimDino={handleUnclaimDino}
              onClaimDino={handleClaimDino}
              onReleaseToWild={handleReleaseToWild}
            />
          )}
        </>
      )}

      {isLobbyOpen && (
        <LobbyModal
          onClose={() => setLobbyOpen(false)}
          onHostRoom={handleHostRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onEnterWorld={handleEnterCoopWorld}
        />
      )}
    </main>
  );
};

export default App;
