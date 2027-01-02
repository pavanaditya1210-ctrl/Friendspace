
import { useState, useEffect } from "react";
import { supabase } from "./lib/supabase";
import "./App.css";



function App() {

  const [activePage, setActivePage] = useState("Home");
  // Dynamic folder management
  const [folders, setFolders] = useState([]);
  const [commonFolder, setCommonFolder] = useState(null);
  const [loading, setLoading] = useState(true);



  // Add folder modal
  const [showCreateFolder, setShowCreateFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [newFolderPasscode, setNewFolderPasscode] = useState("");
  const [folderMessage, setFolderMessage] = useState("");
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [search, setSearch] = useState("");

  const [files, setFiles] = useState([]);


  // Folder unlocking
  const [showUnlock, setShowUnlock] = useState(false);
  const [pendingFolder, setPendingFolder] = useState(null);
  const [enteredPasscode, setEnteredPasscode] = useState("");
  const [unlockError, setUnlockError] = useState("");

  // Upload modal
  const [showUpload, setShowUpload] = useState(false);
  const [uploadFolderId, setUploadFolderId] = useState("");
  const [selectedFiles, setSelectedFiles] = useState([]);

  // Change passcode modal
  const [showChangePasscode, setShowChangePasscode] = useState(false);
  const [oldPasscode, setOldPasscode] = useState("");
  const [newPasscode, setNewPasscode] = useState("");
  const [confirmPasscode, setConfirmPasscode] = useState("");
  const [passcodeMessage, setPasscodeMessage] = useState("");
  useEffect(() => {
    async function loadFolders() {
      setLoading(true);

      try {
        const { data, error } = await supabase.functions.invoke(
          "list-folders"
        );

        if (error) throw error;

        if (!Array.isArray(data?.folders)) {
          throw new Error("Invalid folder response.");
        }

        const common = data.folders.find(
          (folder) => folder.folder_type === "common"
        );

        setCommonFolder(
          common
            ? {
              id: common.id,
              name: common.name,
              owner: "Everyone",
              folder_type: "common",
            }
            : null
        );

        setFolders(
          data.folders
            .filter((folder) => folder.folder_type === "private")
            .map((folder) => ({
              id: folder.id,
              name: folder.name,
              owner: folder.name,
              folder_type: "private",
            }))
        );
      } catch (error) {
        console.error("Loading folders failed:", error);
      } finally {
        setLoading(false);
      }
    }

    loadFolders();
  }, []);

  const allFolders = [

    ...(commonFolder ? [commonFolder] : []),
    ...folders,
  ];
  // Check admin login session
  useEffect(() => {
    let mounted = true;

    async function checkSession() {
      const { data, error } = await supabase.auth.getSession();

      if (mounted) {
        if (error) {
          console.error("Session error:", error);
        }
        setAdminSession(data?.session ?? null);
        setAuthLoading(false);
      }
    }

    checkSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setAdminSession(session);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Admin login
  async function handleAdminLogin(event) {
    event.preventDefault();
    setLoginError("");
    setLoginLoading(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });

    setLoginLoading(false);

    if (error) {
      setLoginError(error.message);
      return;
    }

    setAdminSession(data.session);
    setLoginPassword("");
  }

  // Admin logout
  async function handleAdminLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout error:", error);
    }
  }

  const filteredFolders = allFolders.filter((folder) =>
    folder.name.toLowerCase().includes(search.toLowerCase())
  );
  async function createFolder(event) {
    event.preventDefault();

    const name = newFolderName.trim();
    const passcode = newFolderPasscode.trim();

    if (!name || !passcode) {
      setFolderMessage("Please enter folder name and passcode.");
      return;
    }

    if (passcode.length < 6) {
      setFolderMessage("Passcode must have at least 6 characters.");
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke(
        "create-folder",
        {
          body: { name, passcode },
        }
      );

      if (error) throw error;

      if (!data?.folder) {
        throw new Error(data?.error || "Folder creation failed.");
      }

      setFolders((previous) => [...previous, data.folder]);

      setNewFolderName("");
      setNewFolderPasscode("");
      setFolderMessage("");
      setShowCreateFolder(false);

      alert("Private folder created successfully!");
    } catch (error) {
      console.error("Create folder error:", error);
      setFolderMessage(error.message || "Unable to create folder.");
    }
  }


  // OPEN FOLDER
  function openFolder(folder) {
    if (folder.folder_type === "common") {
      setSelectedFolder(folder);
      setActivePage("Common Folder");
      return;
    }

    setPendingFolder(folder);
    setEnteredPasscode("");
    setUnlockError("");
    setShowUnlock(true);
  }

  // CHECK PASSCODE
  async function unlockFolder(event) {
    event.preventDefault();

    if (!pendingFolder || !enteredPasscode.trim()) {
      setUnlockError("Please enter the folder passcode.");
      return;
    }

    try {
      const { data, error } = await supabase.functions.invoke(
        "verify-folder",
        {
          body: {
            folderName: pendingFolder.name,
            passcode: enteredPasscode,
          },
        }
      );

      if (error) throw error;

      if (!data?.accessToken) {
        throw new Error(data?.error || "Incorrect passcode.");
      }

      sessionStorage.setItem(
        `folder_token_${pendingFolder.id}`,
        data.accessToken
      );

      setSelectedFolder(pendingFolder);
      setActivePage("My Folders");
      setShowUnlock(false);
      setPendingFolder(null);
      setEnteredPasscode("");
      setUnlockError("");
    } catch (error) {
      console.error("Unlock error:", error);
      setUnlockError(error.message || "Incorrect passcode.");
    }
  }

  function openUploadModal(folder = null) {
    setUploadFolderId(folder ? String(folder.id) : String(commonFolder?.id || ""));
    setSelectedFiles([]);
    setShowUpload(true);
  }

  // SELECT FILES
  function handleFileSelection(event) {
    const chosen = Array.from(event.target.files || []);
    setSelectedFiles(chosen);
  }

  // UPLOAD FILES
  function handleUpload(event) {
    event.preventDefault();

    if (selectedFiles.length === 0) {
      alert("Please select photos or videos.");
      return;
    }

    const newFiles = selectedFiles.map((file) => ({
      id: crypto.randomUUID(),
      name: file.name,
      type: file.type.startsWith("video/") ? "video" : "image",
      url: URL.createObjectURL(file),
      folderId: uploadFolderId,
      size: file.size,
    }));

    setFiles((previous) => [...previous, ...newFiles]);

    setShowUpload(false);
    setSelectedFiles([]);
    alert("Files added successfully!");
  }

  // DELETE FILE
  function deleteFile(fileId) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this file?"
    );

    if (!confirmed) return;

    setFiles((previous) => {
      const fileToDelete = previous.find((file) => file.id === fileId);

      if (fileToDelete) {
        URL.revokeObjectURL(fileToDelete.url);
      }

      return previous.filter((file) => file.id !== fileId);
    });
  }

  // CHANGE PRIVATE FOLDER PASSCODE
  function changePasscode(event) {
    event.preventDefault();

    if (oldPasscode !== passcodes[selectedFolder.id]) {
      setPasscodeMessage("Your current passcode is incorrect.");
      return;
    }

    if (newPasscode.length < 4) {
      setPasscodeMessage("New passcode must have at least 4 characters.");
      return;
    }

    if (newPasscode !== confirmPasscode) {
      setPasscodeMessage("New passcodes do not match.");
      return;
    }

    setPasscodes((previous) => ({
      ...previous,
      [selectedFolder.id]: newPasscode,
    }));

    setPasscodeMessage("Passcode changed successfully!");

    setOldPasscode("");
    setNewPasscode("");
    setConfirmPasscode("");

    setTimeout(() => {
      setShowChangePasscode(false);
      setPasscodeMessage("");
    }, 1200);
  }

  // CURRENT FOLDER FILES
  const folderFiles = selectedFolder
    ? files.filter(
      (file) => String(file.folderId) === String(selectedFolder.id)
    )
    : [];

  const photoCount = files.filter((file) => file.type === "image").length;
  const videoCount = files.filter((file) => file.type === "video").length;





  return (
    <div className="app">

      {/* SIDEBAR */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">F</div>
          <h2>FriendSpace</h2>
        </div>

        <p className="menu-heading">MENU</p>

        {["Home", "My Folders", "Common Folder", "Photos", "Videos"].map(
          (item) => (
            <button
              key={item}
              className={`menu-item ${activePage === item ? "active" : ""
                }`}
              onClick={() => {
                setActivePage(item);
                setSelectedFolder(null);
              }}
            >
              <span>
                {item === "Home" && "⌂"}
                {item === "My Folders" && "▣"}
                {item === "Common Folder" && "♧"}
                {item === "Photos" && "▧"}
                {item === "Videos" && "▷"}
              </span>
              {item}
            </button>
          )
        )}

        <div className="sidebar-bottom">

          <div className="profile">
            <div className="avatar">P</div>
            <div>
              <strong>Admin</strong>
              <small>Administrator</small>
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN */}
      <main className="main">

        {/* NAVBAR */}
        <header className="topbar">
          <div className="search-box">
            <span>⌕</span>
            <input
              placeholder="Search folders..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <div className="top-actions">
            <span className="online-status">● Online</span>
            <div className="avatar">P</div>
          </div>
        </header>

        <section className="content">
          {loading && (
            <p>Loading folders...</p>
          )}

          {/* FOLDER VIEW */}
          {selectedFolder ? (
            <>
              <button
                className="back-button"
                onClick={() => {
                  setSelectedFolder(null);
                  setActivePage("Home");
                }}
              >
                ← Back to Dashboard
              </button>

              <div className="welcome-row">
                <div>
                  <h1>📁 {selectedFolder.name}</h1>
                  <p>
                    {selectedFolder.folder_type === "common"
                      ? "Shared memories for all friends"
                      : "Your private photos and videos"}
                  </p>
                </div>

                <div className="folder-actions">
                  {selectedFolder.folder_type !== "common" && (
                    <button
                      className="secondary-button"
                      onClick={() => setShowChangePasscode(true)}
                    >
                      🔑 Change Passcode
                    </button>
                  )}

                  <button
                    className="upload-button"
                    onClick={() => openUploadModal(selectedFolder)}
                  >
                    ＋ Upload Files
                  </button>
                </div>
              </div>

              <div className="file-grid">
                {folderFiles.map((file) => (
                  <div className="file-card" key={file.id}>

                    {file.type === "image" ? (
                      <img src={file.url} alt={file.name} />
                    ) : (
                      <video src={file.url} controls />
                    )}

                    <p title={file.name}>{file.name}</p>

                    <div className="file-actions">

                      <a
                        className="download-button"
                        href={file.url}
                        download={file.name}
                        title="Download file"
                      >
                        ⬇ Download
                      </a>

                      <button
                        className="delete-button"
                        onClick={() => deleteFile(file.id)}
                        title="Delete file"
                      >
                        🗑 Delete
                      </button>

                    </div>
                  </div>
                ))}
              </div>

              {folderFiles.length === 0 && (
                <div className="empty-state">
                  <div>📂</div>
                  <h3>No files yet</h3>
                  <p>Upload your first photo or video.</p>
                  <button
                    className="upload-button"
                    onClick={() => openUploadModal(selectedFolder)}
                  >
                    ＋ Upload Files
                  </button>
                </div>
              )}
            </>
          ) : (

            /* DASHBOARD */
            <>
              <div className="welcome-row">
                <div>
                  <h1>Welcome to FriendSpace 👋</h1>
                  <p>Your memories, organized in one place.</p>
                </div>

                <button
                  className="upload-button"
                  onClick={() => openUploadModal()}
                >
                  ＋ Upload Files
                </button>
              </div>

              {/* STATISTICS */}
              <div className="stats-grid">

                <div className="stat-card">
                  <div className="stat-icon blue">📁</div>
                  <div>
                    <p>Total Folders</p>
                    <h2>{allFolders.length}</h2>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon purple">🖼️</div>
                  <div>
                    <p>Total Photos</p>
                    <h2>{photoCount}</h2>
                  </div>
                </div>

                <div className="stat-card">
                  <div className="stat-icon orange">🎬</div>
                  <div>
                    <p>Total Videos</p>
                    <h2>{videoCount}</h2>
                  </div>
                </div>

              </div>

              {/* FOLDERS */}

              <div className="section-heading folder-heading">
                <div>
                  <h2>Your Folders</h2>
                  <p>Choose a folder to view its memories.</p>
                </div>

                <button
                  className="create-folder-button"
                  onClick={() => {
                    setFolderMessage("");
                    setShowCreateFolder(true);
                  }}
                >
                  + Create New Folder
                </button>
              </div>


              <div className="folder-grid">
                {filteredFolders
                  .filter((folder) => {
                    if (activePage === "My Folders") {
                      return folder.folder_type !== "common";
                    }

                    if (activePage === "Common Folder") {
                      return folder.folder_type === "common";
                    }

                    return true;
                  })
                  .filter((folder) => {
                    if (activePage === "Photos") {
                      return files.some(
                        (file) =>
                          String(file.folderId) === String(folder.id) &&
                          file.type === "image"
                      );
                    }

                    if (activePage === "Videos") {
                      return files.some(
                        (file) =>
                          String(file.folderId) === String(folder.id) &&
                          file.type === "video"
                      );
                    }

                    return true;
                  })
                  .map((folder) => (
                    <div className="folder-card" key={folder.id}>

                      <div
                        className="folder-open-area"
                        onClick={() => openFolder(folder)}
                      >
                        <div className="folder-top">
                          <span className="folder-icon">📁</span>
                          <span className="lock-icon">
                            {folder.folder_type === "common" ? "🌐" : "🔒"}
                          </span>
                        </div>

                        <h3>{folder.name}</h3>

                        <p>
                          {folder.folder_type === "common"
                            ? "Shared with everyone"
                            : "Passcode protected"}
                        </p>

                        <div className="folder-footer">
                          <span>
                            {files.filter(
                              (file) =>
                                String(file.folderId) === String(folder.id)
                            ).length} files
                          </span>
                          <span>{folder.owner}</span>
                        </div>
                      </div>

                      <button
                        className="folder-upload-button"
                        onClick={() => openUploadModal(folder)}
                      >
                        ＋ Upload to this folder
                      </button>

                    </div>
                  ))}
              </div>

              {/* RECENT FILES */}
              <div className="section-heading recent-heading">
                <h2>Recent Uploads</h2>
                <p>Your recently uploaded files.</p>
              </div>

              <div className="recent-list">
                {files.slice(-5).reverse().map((file) => (
                  <div className="recent-item" key={file.id}>
                    <span>
                      {file.type === "video" ? "🎬" : "🖼️"}
                    </span>
                    <span>{file.name}</span>
                    <span className="file-type">{file.type}</span>
                  </div>
                ))}

                {files.length === 0 && (
                  <p className="muted">No uploads yet.</p>
                )}
              </div>
            </>
          )}

        </section>
      </main>

      {/* CREATE NEW FOLDER MODAL */}

      {showCreateFolder && (
        <div className="modal-overlay">
          <form
            className="upload-modal"
            onSubmit={createFolder}
          >
            <button
              type="button"
              className="close-button"
              onClick={() => setShowCreateFolder(false)}
            >
              ×
            </button>

            <div className="upload-icon">📁</div>

            <h2>Create New Folder</h2>

            <p>
              Create a private folder with an individual passcode.
            </p>

            <label className="field-label">
              Folder Name
            </label>

            <input
              className="passcode-input"
              type="text"
              placeholder="Enter folder name"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              required
            />

            <label className="field-label">
              Set Folder Passcode
            </label>

            <input
              className="passcode-input"
              type="password"
              placeholder="Create a passcode"
              value={newFolderPasscode}
              onChange={(e) => setNewFolderPasscode(e.target.value)}
              minLength={6}
              required
            />

            {folderMessage && (
              <p className="error-message">
                {folderMessage}
              </p>
            )}

            <button
              type="submit"
              className="upload-button modal-upload-button"
            >
              Create Private Folder
            </button>

          </form>
        </div>
      )}

      {/* UPLOAD MODAL */}
      {showUpload && (
        <div className="modal-overlay">
          <form className="upload-modal" onSubmit={handleUpload}>

            <button
              type="button"
              className="close-button"
              onClick={() => setShowUpload(false)}
            >
              ×
            </button>

            <div className="upload-icon">☁️</div>

            <h2>Upload Photos & Videos</h2>
            <p>Select the destination folder and files.</p>

            <label className="field-label">
              Select Destination Folder
            </label>

            <select
              className="folder-select"
              value={uploadFolderId}
              onChange={(event) => setUploadFolderId(event.target.value)}
            >
              {allFolders.map((folder) => (
                <option key={folder.id} value={folder.id}>
                  {folder.name}
                </option>
              ))}
            </select>

            <label className="drop-area">
              <span>📤</span>
              <strong>Choose Photos and Videos</strong>
              <small>
                You can select multiple files at once.
              </small>

              <input
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={handleFileSelection}
              />
            </label>

            {selectedFiles.length > 0 && (
              <div className="selected-files">
                <strong>{selectedFiles.length} files selected</strong>

                {selectedFiles.map((file, index) => (
                  <p key={index}>📄 {file.name}</p>
                ))}
              </div>
            )}

            <button
              type="submit"
              className="upload-button modal-upload-button"
            >
              Upload {selectedFiles.length} Files
            </button>

          </form>
        </div>
      )}

      {/* UNLOCK FOLDER MODAL */}
      {showUnlock && pendingFolder && (
        <div className="modal-overlay">
          <form className="upload-modal" onSubmit={unlockFolder}>

            <button
              type="button"
              className="close-button"
              onClick={() => setShowUnlock(false)}
            >
              ×
            </button>

            <div className="upload-icon">🔒</div>

            <h2>Unlock {pendingFolder.name}</h2>
            <p>Enter this folder's passcode to view its contents.</p>

            <input
              className="passcode-input"
              type="password"
              placeholder="Enter folder passcode"
              value={enteredPasscode}
              onChange={(event) => setEnteredPasscode(event.target.value)}
              autoFocus
              required
            />

            {unlockError && (
              <p className="error-message">{unlockError}</p>
            )}

            <button type="submit" className="upload-button modal-upload-button">
              Unlock Folder
            </button>

          </form>
        </div>
      )}

      {/* CHANGE PASSCODE MODAL */}
      {showChangePasscode && selectedFolder && (
        <div className="modal-overlay">
          <form className="upload-modal" onSubmit={changePasscode}>

            <button
              type="button"
              className="close-button"
              onClick={() => {
                setShowChangePasscode(false);
                setPasscodeMessage("");
              }}
            >
              ×
            </button>

            <div className="upload-icon">🔑</div>

            <h2>Change Folder Passcode</h2>
            <p>Update the passcode for {selectedFolder.name}.</p>

            <input
              className="passcode-input"
              type="password"
              placeholder="Current passcode"
              value={oldPasscode}
              onChange={(event) => setOldPasscode(event.target.value)}
              required
            />

            <input
              className="passcode-input"
              type="password"
              placeholder="New passcode"
              value={newPasscode}
              onChange={(event) => setNewPasscode(event.target.value)}
              required
            />

            <input
              className="passcode-input"
              type="password"
              placeholder="Confirm new passcode"
              value={confirmPasscode}
              onChange={(event) => setConfirmPasscode(event.target.value)}
              required
            />

            {passcodeMessage && (
              <p className={
                passcodeMessage.includes("successfully")
                  ? "success-message"
                  : "error-message"
              }>
                {passcodeMessage}
              </p>
            )}

            <button
              type="submit"
              className="upload-button modal-upload-button"
            >
              Update Passcode
            </button>

          </form>
        </div>
      )}

    </div>
  );
}

export default App;
