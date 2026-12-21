import { useState, useCallback } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useChat } from './hooks/useChat';
import { ProfilePanel } from './components/ProfilePanel';
import { ChatArea } from './components/ChatArea';
import { CallOverlay } from './components/CallOverlay';
import { ToastContainer } from './components/ToastContainer';
import { GuideModal } from './components/GuideModal';

function App() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const {
    connected,
    onlineCount,
    isSearching,
    searchSeconds,
    soundEnabled,
    toggleSound,
    userState,
    setUserState,
    messages,
    friends,
    partnerTyping,
    toasts,
    dismissToast,
    pushToast,
    sendMessage,
    sendTyping,
    findPartner,
    cancelSearch,
    addFriend,
    skipPartner,
    leaveChat,
    /* Call state & actions */
    callState,
    incomingCall,
    isVideoCall,
    isMuted,
    isCameraOn,
    localStream,
    remoteStream,
    remoteHasVideo,
    remoteMediaState,
    callDuration,
    hasMultipleCameras,
    isCallMinimized,
    setIsCallMinimized,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    flipCamera,
    switchRequest,
    switchPending,
    requestVideoSwitch,
    respondVideoSwitch,
  } = useChat();

  const handleStartChat = useCallback(
    (searchCode?: string) => {
      findPartner(searchCode);
      setIsSidebarOpen(false);
    },
    [findPartner]
  );

  const handleCopyCode = useCallback(
    async (code: string) => {
      try {
        await navigator.clipboard.writeText(code);
        pushToast('success', 'Access code copied!', `Share "${code}" with your friend.`);
      } catch {
        pushToast('info', 'Your Access Code', code);
      }
    },
    [pushToast]
  );

  const isPartnerFriend = Boolean(
    userState.partnerCode && friends.includes(userState.partnerCode)
  );

  return (
    <div className="flex h-[100dvh] w-screen overflow-hidden bg-[#080d1a] text-slate-100 relative">
      {/* Global Non-Blocking Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Quick Start Guide Modal */}
      <GuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        onStartRandom={() => handleStartChat()}
      />

      {/* Voice / Video Call Overlay */}
      <AnimatePresence>
        <CallOverlay
          callState={callState}
          incomingCall={incomingCall}
          partnerName={userState.partnerName || 'Stranger'}
          isVideoCall={isVideoCall}
          isMuted={isMuted}
          isCameraOn={isCameraOn}
          localStream={localStream}
          remoteStream={remoteStream}
          remoteHasVideo={remoteHasVideo}
          remoteMediaState={remoteMediaState}
          callDuration={callDuration}
          switchRequest={switchRequest}
          switchPending={switchPending}
          hasMultipleCameras={hasMultipleCameras}
          isMinimized={isCallMinimized}
          onToggleMinimize={() => setIsCallMinimized((prev) => !prev)}
          onAccept={acceptCall}
          onReject={rejectCall}
          onEnd={endCall}
          onToggleMute={toggleMute}
          onToggleCamera={toggleCamera}
          onFlipCamera={flipCamera}
          onSwitchToVideo={requestVideoSwitch}
          onRespondSwitch={respondVideoSwitch}
        />
      </AnimatePresence>

      {/* Left Sidebar / Profile Panel */}
      <ProfilePanel
        connected={connected}
        onlineCount={onlineCount}
        isSearching={isSearching}
        soundEnabled={soundEnabled}
        userState={userState}
        setUserState={setUserState}
        friends={friends}
        onStartChat={handleStartChat}
        onCancelSearch={cancelSearch}
        onToggleSound={toggleSound}
        onOpenGuide={() => {
          setIsSidebarOpen(false);
          setIsGuideOpen(true);
        }}
        onCopyCode={handleCopyCode}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Chat / Onboarding Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full relative">
        <ChatArea
          connected={connected}
          onlineCount={onlineCount}
          isSearching={isSearching}
          searchSeconds={searchSeconds}
          messages={messages}
          partnerName={userState.partnerName}
          partnerCode={userState.partnerCode}
          partnerTyping={partnerTyping}
          callState={callState}
          isPartnerFriend={isPartnerFriend}
          onOpenSidebar={() => setIsSidebarOpen(true)}
          onOpenGuide={() => setIsGuideOpen(true)}
          onStartRandom={() => handleStartChat()}
          onCancelSearch={cancelSearch}
          onSendMessage={sendMessage}
          onSendTyping={sendTyping}
          onSkip={skipPartner}
          onLeave={leaveChat}
          onAddFriend={addFriend}
          onStartCall={startCall}
        />
      </main>
    </div>
  );
}

export default App;
