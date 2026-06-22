const { 
  Client, 
  GatewayIntentBits, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  ModalBuilder, 
  TextInputBuilder, 
  TextInputStyle,
  PermissionFlagsBits,
  ChannelType,
  Events
} = require('discord.js');
const dotenv = require('dotenv');

dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
  ]
});

const TOKEN = process.env.DISCORD_TOKEN;
const EMBED_CHANNEL_ID = process.env.EMBED_CHANNEL_ID;
const TICKET_CATEGORY_ID = process.env.TICKET_CATEGORY_ID;
const TESTER_ROLE_ID = process.env.TESTER_ROLE_ID;

client.once(Events.ClientReady, () => {
  console.log(`Bot logged in as ${client.user.tag}!`);
});

// Handling Interactions
client.on('interactionCreate', async (interaction) => {
  try {
    // 1. Slash Command to setup the Ticket Embed
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'setup-ticket') {
        // Only allow members with administrator privileges to setup the ticket
        if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({ 
            content: 'You need Administrator permissions to run this command.', 
            ephemeral: true 
          });
        }

        const channel = await interaction.guild.channels.fetch(EMBED_CHANNEL_ID).catch(() => null);
        if (!channel) {
          return interaction.reply({
            content: `Could not find the target channel with ID ${EMBED_CHANNEL_ID}. Please double-check your .env configuration.`,
            ephemeral: true
          });
        }

        const embed = new EmbedBuilder()
          .setTitle('Tier Testing Ticket')
          .setDescription('Click on **Get Tested** Button To create a Tier Testing Ticket. Fill the Form and wait for the Tier Tester to Reply.')
          .setColor('#0099ff')
          .setTimestamp();

        const btn = new ButtonBuilder()
          .setCustomId('get_tested_btn')
          .setLabel('Get Tested')
          .setStyle(ButtonStyle.Primary);

        const row = new ActionRowBuilder().addComponents(btn);

        await channel.send({ embeds: [embed], components: [row] });

        return interaction.reply({ 
          content: `Successfully sent the Ticket Embed to <#${EMBED_CHANNEL_ID}>!`, 
          ephemeral: true 
        });
      }
    }

    // 2. Button Interactions
    if (interaction.isButton()) {
      // "Get Tested" Button
      if (interaction.customId === 'get_tested_btn') {
        const modal = new ModalBuilder()
          .setCustomId('ticket_modal')
          .setTitle('Tier Testing Application');

        const mcUsernameInput = new TextInputBuilder()
          .setCustomId('mc_username')
          .setLabel('Minecraft Username')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Enter your Minecraft username')
          .setRequired(true);

        const regionInput = new TextInputBuilder()
          .setCustomId('region')
          .setLabel('Region')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('e.g. NA, EU, ASIA, etc.')
          .setRequired(true);

        const deviceInput = new TextInputBuilder()
          .setCustomId('device')
          .setLabel('Device')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('e.g. PC, Mobile, Console, etc.')
          .setRequired(true);

        const firstActionRow = new ActionRowBuilder().addComponents(mcUsernameInput);
        const secondActionRow = new ActionRowBuilder().addComponents(regionInput);
        const thirdActionRow = new ActionRowBuilder().addComponents(deviceInput);

        modal.addComponents(firstActionRow, secondActionRow, thirdActionRow);

        await interaction.showModal(modal);
      }

      // "Close Ticket" Button
      if (interaction.customId === 'close_ticket_btn') {
        const topic = interaction.channel.topic || '';
        const isCreator = topic.includes(interaction.user.id);
        const isTester = interaction.member.roles.cache.has(TESTER_ROLE_ID);
        const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.Administrator);

        if (isCreator || isTester || isAdmin) {
          await interaction.reply('This ticket will be closed and deleted in 5 seconds...');
          setTimeout(() => {
            interaction.channel.delete().catch((err) => {
              console.error('Failed to delete channel:', err);
            });
          }, 5000);
        } else {
          await interaction.reply({ 
            content: 'You do not have permission to close this ticket.', 
            ephemeral: true 
          });
        }
      }
    }

    // 3. Modal Form Submission
    if (interaction.isModalSubmit()) {
      if (interaction.customId === 'ticket_modal') {
        const mcUsername = interaction.fields.getTextInputValue('mc_username');
        const region = interaction.fields.getTextInputValue('region');
        const device = interaction.fields.getTextInputValue('device');

        await interaction.deferReply({ ephemeral: true });

        const guild = interaction.guild;
        
        // Clean/sanitize channel name
        const channelName = mcUsername.toLowerCase().replace(/[^a-z0-9-_]/g, '-').slice(0, 100) || 'ticket';

        // Check if category exists
        const category = guild.channels.cache.get(TICKET_CATEGORY_ID);
        if (!category || category.type !== ChannelType.GuildCategory) {
          console.warn(`Category with ID ${TICKET_CATEGORY_ID} not found or is not a category. Creating channel in root folder.`);
        }

        // Set permissions
        const permissionOverwrites = [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel],
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
            ],
          },
          {
            id: TESTER_ROLE_ID,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
            ],
          },
          {
            id: client.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ]
          }
        ];

        // Create the channel
        const newChannel = await guild.channels.create({
          name: channelName,
          type: ChannelType.GuildText,
          parent: category ? TICKET_CATEGORY_ID : null,
          topic: `Ticket Creator: ${interaction.user.id} | Minecraft Username: ${mcUsername}`,
          permissionOverwrites: permissionOverwrites
        });

        // Welcome Embed inside the new channel
        const welcomeEmbed = new EmbedBuilder()
          .setTitle('Tier Testing Application')
          .setDescription(`Welcome to your Tier Testing Ticket, <@${interaction.user.id}>! A <@&${TESTER_ROLE_ID}> will assist you shortly.`)
          .setColor('#00ff66')
          .addFields(
            { name: 'Minecraft Username', value: mcUsername, inline: true },
            { name: 'Region', value: region, inline: true },
            { name: 'Device', value: device, inline: true }
          )
          .setTimestamp();

        const closeBtn = new ButtonBuilder()
          .setCustomId('close_ticket_btn')
          .setLabel('Close Ticket')
          .setStyle(ButtonStyle.Danger);

        const row = new ActionRowBuilder().addComponents(closeBtn);

        await newChannel.send({
          content: `<@${interaction.user.id}> | <@&${TESTER_ROLE_ID}>`,
          embeds: [welcomeEmbed],
          components: [row]
        });

        await interaction.editReply({
          content: `Your testing ticket has been created! Access it here: <#${newChannel.id}>`
        });
      }
    }
  } catch (error) {
    console.error('Error handling interaction:', error);
    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.followUp({ 
          content: 'There was an error while processing your interaction.', 
          ephemeral: true 
        });
      } else {
        await interaction.reply({ 
          content: 'There was an error while processing your interaction.', 
          ephemeral: true 
        });
      }
    } catch (e) {
      console.error('Error sending error reply:', e);
    }
  }
});

client.login(TOKEN);
