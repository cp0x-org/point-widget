'use client';

import { useState } from 'react';
import { useGetPortfolio } from '@/services/octav/loader';
import { useUserPoints } from '@/hooks/useUserPoints';
import { usePointBook } from '@/hooks/usePointBook';
import {
  amount,
  bookFromStorage,
  editorAmount,
  editableAmount,
  holdings,
  priceScenario,
  walletId,
  type Project,
} from '@/lib/points';
import PointBalances from './point-balances';
import AssetsPie from './assets-pie';

// Utility function to format numbers with commas and proper decimal points
const formatNumber = (value: number, decimals: number = 2): string => {
  if (value > 0 && value < 10 ** -decimals) return editableAmount(value);
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
};

// Function to format input values for display on blur
const formatInputValue = (value: string): string => {
  if (!value) return '';
  const num = editorAmount(value);
  if (num === null) return value;
  const [whole, part] = editableAmount(num).split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part ? '.' + part : '');
};

const parseInputValue = (value: string): string =>
  /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(value) ? value.replace(/,/g, '') : value;

export default function Treasure() {
  const wallet = walletId(process.env.NEXT_PUBLIC_WALLET_ADDRESS);
  if (!wallet)
    return (
      <p className="p-6" role="alert">
        Configure a wallet to load point balances.
      </p>
    );
  return <WalletView key={wallet} account={wallet} />;
}

export function WalletView({ account }: { account: string }) {
  const { data, isLoading, isSuccess, isFetching, error } = useGetPortfolio(
    { address: account, includeImages: true, includeExplorerUrls: true, waitForSync: true },
    { retry: false }
  );
  const source = useUserPoints(account);
  const { book: stored, save, previous, scenarios, error: storageError } = usePointBook(account);
  const writable = stored !== null;
  const book = stored ?? bookFromStorage(null, account);
  const [validation, setValidation] = useState('');
  const [projectName, setProjectName] = useState('');
  const [projectFDV, setProjectFDV] = useState('');
  const [tokenPercent, setTokenPercent] = useState('');
  const [totalPoints, setTotalPoints] = useState('');
  const [editingProject, setEditingProject] = useState<number | null>(null);
  const [editValues, setEditValues] = useState<{
    name: string;
    fdv: string;
    percent: string;
    totalPoints: string;
  }>({
    name: '',
    fdv: '',
    percent: '',
    totalPoints: '',
  });

  const [inputFocused, setInputFocused] = useState<{
    projectFDV: boolean;
    tokenPercent: boolean;
    totalPoints: boolean;
    editFDV: boolean;
    editPercent: boolean;
    editTotalPoints: boolean;
  }>({
    projectFDV: false,
    tokenPercent: false,
    totalPoints: false,
    editFDV: false,
    editPercent: false,
    editTotalPoints: false,
  });

  const projects = book.projects;
  const rows = holdings(book, source.data);
  const matched = isSuccess && !isFetching && data && walletId(data.address) === account;
  const apiAssets = matched
    ? Object.values(data.assetByProtocols ?? {}).flatMap((asset) => {
        const value = amount(asset.value);
        return value !== null && value > 0 ? [{ name: asset.name, value }] : [];
      })
    : [];
  const priced = rows.flatMap((row) =>
    row.value !== null && row.value > 0
      ? [
          {
            name: row.displayName + ' · ' + (row.origin === 'manual' ? 'Manual' : source.data?.provider),
            value: row.value,
          },
        ]
      : []
  );
  const assetsPieData = [...apiAssets, ...priced];
  const saveScenario = (p: Project | null) => {
    if (!p) {
      setValidation('Check the name, FDV, percentage (0 to 100) and positive total supply.');
      return false;
    }
    if (Object.values(projects).some((item) => item.id !== p.id && item.name === p.name)) {
      setValidation('That scenario name is already in use.');
      return false;
    }
    setValidation('');
    return save({ ...book, projects: { ...projects, [p.id]: p } });
  };
  const handleAddProjectData = () => {
    const project = priceScenario(
      Date.now(),
      projectName,
      editorAmount(projectFDV),
      editorAmount(tokenPercent),
      editorAmount(totalPoints)
    );
    if (saveScenario(project)) {
      setProjectName('');
      setProjectFDV('');
      setTokenPercent('');
      setTotalPoints('');
    }
  };
  const handleDeleteProject = (id: number) => {
    const remaining = { ...projects };
    delete remaining[id];
    const links = Object.fromEntries(Object.entries(book.links).filter(([, choice]) => choice !== id));
    save({ ...book, projects: remaining, links });
  };
  const handleEditProject = (project: Project) => {
    setEditingProject(project.id);
    setEditValues({
      name: project.name,
      fdv: editableAmount(project.fdv),
      percent: editableAmount(project.percent),
      totalPoints: editableAmount(project.totalPoints),
    });
  };

  const handleSaveProject = (id: number) => {
    const p = priceScenario(
      id,
      editValues.name,
      editorAmount(editValues.fdv),
      editorAmount(editValues.percent),
      editorAmount(editValues.totalPoints)
    );
    if (saveScenario(p)) setEditingProject(null);
  };
  const handleCancelEdit = () => {
    setEditingProject(null);
    setEditValues({
      name: '',
      fdv: '',
      percent: '',
      totalPoints: '',
    });
  };

  return (
    <div className="h-[calc(100dvh-6rem)] overflow-y-auto space-y-6 p-3 sm:p-6">
      {storageError && (
        <p role="alert" className="break-all text-red-800">
          {storageError}
        </p>
      )}
      <PointBalances
        writable={writable}
        book={book}
        save={save}
        previous={previous}
        rows={rows}
        snapshot={source.data}
        loading={source.loading}
        failed={source.failed}
        refresh={source.refresh}
      />
      <div className="space-y-3">
        <h3 className="text-lg font-semibold text-gray-800">Portfolio and selected point estimates</h3>
        <p className="text-sm text-gray-700">
          {isLoading || isFetching
            ? 'Loading portfolio…'
            : error || !matched
              ? 'Portfolio unavailable. Only selected scenarios are shown.'
              : 'Point values are estimates based on your selected scenarios.'}
        </p>
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <AssetsPie data={assetsPieData} />
        </div>
      </div>
      <fieldset disabled={!writable} className="min-w-0 space-y-6 disabled:opacity-80">
        {scenarios.length > 0 && (
          <section className="space-y-2 rounded-lg border bg-white p-4 text-gray-800">
            <h3 className="font-semibold">Older scenarios</h3>
            <p className="text-sm">Review the inputs and save a new scenario for this wallet.</p>
            {scenarios.map((p, i) => (
              <button
                className="mr-3 break-all text-blue-700"
                key={i}
                onClick={() => {
                  setProjectName(p.name);
                  setProjectFDV(editableAmount(p.fdv));
                  setTokenPercent(editableAmount(p.percent));
                  setTotalPoints(editableAmount(p.totalPoints));
                }}
              >
                Use inputs from {p.name}
              </button>
            ))}
          </section>
        )}
        {validation && (
          <p role="alert" className="text-red-800">
            {validation}
          </p>
        )}
        <div className="space-y-3 bg-white border border-gray-200 rounded-lg p-4">
          <h3 className="text-lg font-semibold text-gray-800">Project Configuration</h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
            <div className="space-y-1">
              <label htmlFor="projectName" className="text-sm font-medium text-gray-700">
                Project Name
              </label>
              <input
                type="text"
                id="projectName"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-md"
                placeholder="e.g. Backpack"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="projectFDV" className="text-sm font-medium text-gray-700">
                Project Apr. FDV ($)
              </label>
              <input
                type="text"
                id="projectFDV"
                value={inputFocused.projectFDV ? projectFDV : formatInputValue(projectFDV)}
                onChange={(e) => setProjectFDV(parseInputValue(e.target.value))}
                onFocus={() => setInputFocused((prev) => ({ ...prev, projectFDV: true }))}
                onBlur={() => setInputFocused((prev) => ({ ...prev, projectFDV: false }))}
                className="w-full p-2 border border-gray-300 rounded-md"
                placeholder="e.g. 10000000"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="tokenPercent" className="text-sm font-medium text-gray-700">
                Project Token Percent
              </label>
              <input
                type="text"
                id="tokenPercent"
                value={inputFocused.tokenPercent ? tokenPercent : formatInputValue(tokenPercent)}
                onChange={(e) => setTokenPercent(parseInputValue(e.target.value))}
                onFocus={() => setInputFocused((prev) => ({ ...prev, tokenPercent: true }))}
                onBlur={() => setInputFocused((prev) => ({ ...prev, tokenPercent: false }))}
                className="w-full p-2 border border-gray-300 rounded-md"
                placeholder="e.g. 50.25"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="totalPoints" className="text-sm font-medium text-gray-700">
                Total Points
              </label>
              <input
                type="text"
                id="totalPoints"
                value={inputFocused.totalPoints ? totalPoints : formatInputValue(totalPoints)}
                onChange={(e) => setTotalPoints(parseInputValue(e.target.value))}
                onFocus={() => setInputFocused((prev) => ({ ...prev, totalPoints: true }))}
                onBlur={() => setInputFocused((prev) => ({ ...prev, totalPoints: false }))}
                className="w-full p-2 border border-gray-300 rounded-md"
                placeholder="e.g. 1000000"
              />
            </div>
            <button
              onClick={handleAddProjectData}
              className="bg-blue-700 text-white p-2 rounded-md hover:bg-blue-600 transition-colors md:mt-6"
            >
              Save scenario
            </button>
          </div>
        </div>

        {Object.values(projects).length > 0 && (
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-gray-800">My Project Configuration</h3>
            <div className="bg-white border border-gray-200 rounded-lg p-4 overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b">
                    <th className="p-2 font-semibold text-gray-600">Name</th>
                    <th className="p-2 font-semibold text-gray-600">FDV</th>
                    <th className="p-2 font-semibold text-gray-600">%, tokens</th>
                    <th className="p-2 font-semibold text-gray-600">Total Points</th>
                    <th className="p-2 font-semibold text-gray-600">Point Price</th>
                    <th className="p-2 font-semibold text-gray-600 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(projects).map((pr) => (
                    <tr key={pr.id} className="border-b hover:bg-gray-50">
                      <td className="p-2">
                        {editingProject === pr.id ? (
                          <input
                            type="text"
                            value={editValues.name}
                            onChange={(e) => setEditValues((prev) => ({ ...prev, name: e.target.value }))}
                            className="w-full p-1 border border-gray-300 rounded text-sm"
                          />
                        ) : (
                          <span className="font-medium text-gray-800">{pr.name}</span>
                        )}
                      </td>
                      <td className="p-2">
                        {editingProject === pr.id ? (
                          <input
                            type="text"
                            value={inputFocused.editFDV ? editValues.fdv : formatInputValue(editValues.fdv)}
                            onChange={(e) =>
                              setEditValues((prev) => ({ ...prev, fdv: parseInputValue(e.target.value) }))
                            }
                            onFocus={() => setInputFocused((prev) => ({ ...prev, editFDV: true }))}
                            onBlur={() => setInputFocused((prev) => ({ ...prev, editFDV: false }))}
                            className="w-full p-1 border border-gray-300 rounded text-sm"
                          />
                        ) : (
                          <span className="text-gray-600">${formatNumber(pr.fdv)}</span>
                        )}
                      </td>
                      <td className="p-2">
                        {editingProject === pr.id ? (
                          <input
                            type="text"
                            value={inputFocused.editPercent ? editValues.percent : formatInputValue(editValues.percent)}
                            onChange={(e) =>
                              setEditValues((prev) => ({ ...prev, percent: parseInputValue(e.target.value) }))
                            }
                            onFocus={() => setInputFocused((prev) => ({ ...prev, editPercent: true }))}
                            onBlur={() => setInputFocused((prev) => ({ ...prev, editPercent: false }))}
                            className="w-full p-1 border border-gray-300 rounded text-sm"
                          />
                        ) : (
                          <span className="text-gray-600">{pr.percent} %</span>
                        )}
                      </td>
                      <td className="p-2">
                        {editingProject === pr.id ? (
                          <input
                            type="text"
                            value={
                              inputFocused.editTotalPoints
                                ? editValues.totalPoints
                                : formatInputValue(editValues.totalPoints)
                            }
                            onChange={(e) =>
                              setEditValues((prev) => ({ ...prev, totalPoints: parseInputValue(e.target.value) }))
                            }
                            onFocus={() => setInputFocused((prev) => ({ ...prev, editTotalPoints: true }))}
                            onBlur={() => setInputFocused((prev) => ({ ...prev, editTotalPoints: false }))}
                            className="w-full p-1 border border-gray-300 rounded text-sm"
                          />
                        ) : (
                          <span className="text-gray-600">{formatNumber(pr.totalPoints, 0)}</span>
                        )}
                      </td>
                      <td className="p-2 text-gray-600">${formatNumber(pr.pointPrice, 6)}</td>
                      <td className="p-2 text-right">
                        {editingProject === pr.id ? (
                          <div className="space-x-2">
                            <button
                              onClick={() => handleSaveProject(pr.id)}
                              className="text-green-600 hover:text-green-800 font-semibold text-sm"
                            >
                              Save
                            </button>
                            <button
                              onClick={handleCancelEdit}
                              className="text-gray-500 hover:text-gray-700 font-semibold text-sm"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="space-x-2">
                            <button
                              onClick={() => handleEditProject(pr)}
                              className="text-blue-500 hover:text-blue-700 font-semibold text-sm"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDeleteProject(pr.id)}
                              className="text-red-500 hover:text-red-700 font-semibold text-sm"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </fieldset>
    </div>
  );
}
