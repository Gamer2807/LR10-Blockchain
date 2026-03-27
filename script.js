import { ethers } from "https://cdnjs.cloudflare.com/ajax/libs/ethers/6.7.0/ethers.min.js";

const contractAddress = "0xEBc7E212f90C74cFb616727507314DbA0031B955"; 

const ABI = [
	{
		"inputs": [
			{
				"internalType": "uint256",
				"name": "_choice",
				"type": "uint256"
			}
		],
		"name": "play",
		"outputs": [
			{
				"internalType": "bool",
				"name": "",
				"type": "bool"
			}
		],
		"stateMutability": "payable",
		"type": "function"
	},
	{
		"inputs": [],
		"stateMutability": "payable",
		"type": "constructor"
	},
	{
		"inputs": [],
		"name": "ReentrancyGuardReentrantCall",
		"type": "error"
	},
	{
		"anonymous": false,
		"inputs": [
			{
				"indexed": true,
				"internalType": "address",
				"name": "player",
				"type": "address"
			},
			{
				"indexed": false,
				"internalType": "uint256",
				"name": "playerChoice",
				"type": "uint256"
			},
			{
				"indexed": false,
				"internalType": "uint256",
				"name": "contractChoice",
				"type": "uint256"
			},
			{
				"indexed": false,
				"internalType": "bool",
				"name": "isWinner",
				"type": "bool"
			},
			{
				"indexed": false,
				"internalType": "uint256",
				"name": "amount",
				"type": "uint256"
			}
		],
		"name": "GamePlayed",
		"type": "event"
	},
	{
		"inputs": [],
		"name": "withdraw",
		"outputs": [],
		"stateMutability": "nonpayable",
		"type": "function"
	},
	{
		"stateMutability": "payable",
		"type": "receive"
	},
	{
		"inputs": [],
		"name": "getBalance",
		"outputs": [
			{
				"internalType": "uint256",
				"name": "",
				"type": "uint256"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "minBet",
		"outputs": [
			{
				"internalType": "uint256",
				"name": "",
				"type": "uint256"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "owner",
		"outputs": [
			{
				"internalType": "address",
				"name": "",
				"type": "address"
			}
		],
		"stateMutability": "view",
		"type": "function"
	}
];

let provider, signer, contract;

const choiceNames = { 0: "✊ Камень", 1: "✌️ Ножницы", 2: "✋ Бумага" };

async function init() {
    if (!window.ethereum) {
        alert("Установите MetaMask!");
        return false;
    }
    
    provider = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer = await provider.getSigner();
    contract = new ethers.Contract(contractAddress, ABI, signer);
    
    console.log("Подключен аккаунт:", await signer.getAddress());
    await updateContractBalance();
    return true;
}

async function updateContractBalance() {
    try {
        const balanceWei = await contract.getBalance();
        const balanceBNB = ethers.formatEther(balanceWei);
        document.getElementById("contractBalance").innerText = parseFloat(balanceBNB).toFixed(6);
    } catch (error) {
        console.error("Ошибка баланса:", error);
    }
}

async function play(choice) {
    try {
        const betAmount = parseFloat(document.getElementById("betAmount").value);
        if (isNaN(betAmount) || betAmount <= 0) {
            alert("Введите корректную сумму ставки!");
            return;
        }
        
        const amountInWei = ethers.parseEther(betAmount.toString());
        
        const resultEl = document.getElementById("result");
        resultEl.innerHTML = "⏳ Отправка транзакции... Подтвердите в MetaMask";
        
        const tx = await contract.play(choice, { value: amountInWei });
        
        resultEl.innerHTML = "⏳ Транзакция отправлена! Ожидание подтверждения...";
        
        await tx.wait();
        
        await updateContractBalance();
        await getGamePlayed();
        
    } catch (error) {
        console.error(error);
        let msg = "❌ Ошибка! ";
        if (error.reason) msg += error.reason;
        else if (error.message?.includes("user rejected")) msg = "❌ Транзакция отклонена";
        else if (error.message?.includes("insufficient funds")) msg = "❌ Недостаточно средств на счете";
        else msg += error.message?.split("(")[0] || "Попробуй еще раз";
        document.getElementById("result").innerHTML = msg;
    }
}

async function getGamePlayed() {
    try {
        const currentBlock = await provider.getBlockNumber();
        const fromBlock = currentBlock - 5000;
        
        const events = await contract.queryFilter("GamePlayed", fromBlock, currentBlock);
        
        if (events.length === 0) {
            document.getElementById("result").innerHTML = "📭 Нет сыгранных игр";
            return;
        }
        
        const last = events[events.length - 1];
        const player = last.args.player;
        const playerChoice = last.args.playerChoice;
        const contractChoice = last.args.contractChoice;
        const isWinner = last.args.isWinner;
        const amount = last.args.amount;
        
        const amountBNB = ethers.formatEther(amount);
        const shortAddr = player.slice(0,6) + "..." + player.slice(-4);
        
        // Определяем результат: победа, поражение или ничья
        let resultText = "";
        let bonus = "";
        
        if (playerChoice === contractChoice) {
            resultText = "🤝 НИЧЬЯ! 🤝";
            bonus = ` (ставка ${amountBNB} tBNB возвращена)`;
        } else if (isWinner) {
            resultText = "🏆 ПОБЕДА! 🏆";
            bonus = ` (выиграл ${parseFloat(amountBNB)*2} tBNB)`;
        } else {
            resultText = "😞 ПРОИГРЫШ 😞";
            bonus = ` (проиграл ${amountBNB} tBNB)`;
        }
        
        document.getElementById("result").innerHTML = `
            <strong>${resultText}</strong><br>
            🎮 Ваш выбор: ${choiceNames[playerChoice]}<br>
            🤖 Выбор контракта: ${choiceNames[contractChoice]}<br>
            💰 Ставка: ${amountBNB} tBNB${bonus}<br>
            👤 Игрок: ${shortAddr}
        `;
        
        console.log("Результат:", playerChoice === contractChoice ? "НИЧЬЯ" : (isWinner ? "ПОБЕДА" : "ПРОИГРЫШ"));
        console.log("Ваш выбор:", choiceNames[playerChoice]);
        console.log("Выбор контракта:", choiceNames[contractChoice]);
        
    } catch (error) {
        console.error(error);
        document.getElementById("result").innerHTML = "❌ Ошибка получения результата: " + error.message;
    }
}

async function startApp() {
    const ok = await init();
    if (!ok) return;
    
    document.getElementById("play0").addEventListener("click", () => play(0));
    document.getElementById("play1").addEventListener("click", () => play(1));
    document.getElementById("play2").addEventListener("click", () => play(2));
    document.getElementById("getGamePlayed").addEventListener("click", getGamePlayed);
    
    console.log("Приложение запущено!");
}

startApp().catch(console.error);