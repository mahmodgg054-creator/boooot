const {
  Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder,
  TextInputStyle, ChannelType, PermissionFlagsBits,
  StringSelectMenuBuilder, StringSelectMenuOptionBuilder,
  MessageFlags
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,        // ✅ fixed: removed extra "Guilds,"
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
  ]
});

const TOKEN = 'MTUyNzYzMTEzMTkxNzE1NjU1Mw.G3rDUJ.jLeWJJnyF4qjxNCYQCqk3KZ29Z_RdRxnNrL7Aw';

// ========== Global error handler ==========
process.on('unhandledRejection', (error) => {
  console.error('Unhandled rejection:', error);
});

// ========== Configuration ==========
let config = {
  guildId: null,
  categoryId: null,
  staffRoleId: null,
  logsChannelId: null,
  ratingChannelId: null
};

// ========== Order ticket settings ==========
let orderTicketSettings = {
  title: '🛍️ New Order',
  description: 'Welcome! You will be contacted shortly to complete your order.',
  image: null,
  color: '#FF6B00'
};

// ========== Points database ==========
const points = new Map();

// ========== Open tickets ==========
const openTickets = new Map();

// ========== Bot ready ==========
client.once('ready', () => {
  console.log(`✅ ${client.user.tag} is online!`);
  client.user.setActivity('CodeX | !help');
});

// ========== Commands ==========
client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const args = message.content.trim().split(/ +/);
  const command = args.shift().toLowerCase();

  try {
    // ----- !help -----
    if (command === '!help') {
      const embed = new EmbedBuilder()
        .setTitle('📋 CodeX Bot Commands')
        .setColor('#00ff00')
        .addFields(
          { name: '!help', value: 'Show all commands' },
          { name: '!setup', value: 'Setup system (Admin)' },
          { name: '!setuporder', value: 'Customize order ticket (Admin)' },
          { name: '!createstore', value: 'Create store panel (Admin)' },
          { name: '!close', value: 'Close current order ticket' },
          { name: '!add @user', value: 'Add user to ticket' },
          { name: '!remove @user', value: 'Remove user from ticket' },
          { name: '!rename name', value: 'Rename ticket' },
          { name: '!points [@user]', value: 'Show points' },
          { name: '!staffpoints', value: 'Show staff points (Admin)' },
          { name: '!rate @user <1-5>', value: 'Add points (Admin)' }
        );
      return message.channel.send({ embeds: [embed] });
    }

    // ----- !setup -----
    if (command === '!setup') {
      if (!message.member.permissions.has(PermissionFlagsBits.Administrator))
        return message.reply('❌ Admin only.');

      config.guildId = message.guild.id;

      const categories = message.guild.channels.cache
        .filter(c => c.type === ChannelType.GuildCategory)
        .map(c => ({ label: c.name, value: c.id }));
      if (!categories.length) return message.reply('❌ No categories found.');

      const catMenu = new StringSelectMenuBuilder()
        .setCustomId('setup_category')
        .setPlaceholder('📁 Select ticket category')
        .addOptions(categories.map(c =>
          new StringSelectMenuOptionBuilder().setLabel(c.label).setValue(c.value)
        ));

      const roles = message.guild.roles.cache
        .filter(r => r.id !== message.guild.id)
        .map(r => ({ label: r.name, value: r.id }))
        .slice(0, 25);
      const roleMenu = new StringSelectMenuBuilder()
        .setCustomId('setup_role')
        .setPlaceholder('🛡️ Select staff role')
        .addOptions(roles.map(r =>
          new StringSelectMenuOptionBuilder().setLabel(r.label).setValue(r.value)
        ));

      const channels = message.guild.channels.cache
        .filter(c => c.type === ChannelType.GuildText)
        .map(c => ({ label: c.name, value: c.id }))
        .slice(0, 25);
      const logsMenu = new StringSelectMenuBuilder()
        .setCustomId('setup_logs')
        .setPlaceholder('📋 Select logs channel')
        .addOptions(channels.map(c =>
          new StringSelectMenuOptionBuilder().setLabel(c.label).setValue(c.value)
        ));
      const ratingMenu = new StringSelectMenuBuilder()
        .setCustomId('setup_rating')
        .setPlaceholder('⭐ Select rating channel')
        .addOptions(channels.map(c =>
          new StringSelectMenuOptionBuilder().setLabel(c.label).setValue(c.value)
        ));

      await message.channel.send({
        embeds: [new EmbedBuilder().setTitle('⚙️ Setup Menu').setColor('#0099ff')],
        components: [
          new ActionRowBuilder().addComponents(catMenu),
          new ActionRowBuilder().addComponents(roleMenu),
          new ActionRowBuilder().addComponents(logsMenu),
          new ActionRowBuilder().addComponents(ratingMenu)
        ]
      });
      return message.delete().catch(() => {});
    }

    // ----- !setuporder -----
    if (command === '!setuporder') {
      if (!message.member.permissions.has(PermissionFlagsBits.Administrator))
        return message.reply('❌ Admin only.');

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_setup_order_modal')
          .setLabel('📝 Open Order Ticket Customization')
          .setStyle(ButtonStyle.Primary)
      );
      await message.channel.send({
        content: 'Click the button to customize the order ticket:',
        components: [row]
      });
      return message.delete().catch(() => {});
    }

    // ----- !createstore -----
    if (command === '!createstore') {
      if (!message.member.permissions.has(PermissionFlagsBits.Administrator))
        return message.reply('❌ Admin only.');

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('open_store_modal')
          .setLabel('📝 Create New Product')
          .setStyle(ButtonStyle.Success)
      );
      await message.channel.send({
        content: 'Click the button to create a store panel:',
        components: [row]
      });
      return message.delete().catch(() => {});
    }

    // ----- !close -----
    if (command === '!close') {
      const channel = message.channel;
      if (!channel.name.startsWith('order-'))
        return message.reply('❌ This is not an order ticket.');

      const ticketData = openTickets.get(channel.id);
      if (!ticketData) return message.reply('❌ Ticket data not found.');

      const user = await client.users.fetch(ticketData.userId).catch(() => null);
      if (user) {
        await user.send({
          content: '📝 Please rate your order experience:',
          components: [new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId(`open_rating_${channel.id}`)
              .setLabel('⭐ Rate Now')
              .setStyle(ButtonStyle.Primary)
          )]
        }).catch(() => {});
      }
      await message.reply('🔒 Closing ticket... Rating request sent.');

      setTimeout(async () => {
        try { await channel.delete(); openTickets.delete(channel.id); } catch (e) {}
      }, 5000);
    }

    // ----- !add, !remove, !rename -----
    if (command === '!add') {
      if (!message.channel.name.startsWith('order-'))
        return message.reply('❌ Not an order ticket.');
      const user = message.mentions.users.first();
      if (!user) return message.reply('❌ Mention a user: `!add @user`');
      await message.channel.permissionOverwrites.create(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true
      });
      await message.reply(`✅ Added ${user}`);
    }

    if (command === '!remove') {
      if (!message.channel.name.startsWith('order-'))
        return message.reply('❌ Not an order ticket.');
      const user = message.mentions.users.first();
      if (!user) return message.reply('❌ Mention a user: `!remove @user`');
      await message.channel.permissionOverwrites.delete(user.id);
      await message.reply(`✅ Removed ${user}`);
    }

    if (command === '!rename') {
      if (!message.channel.name.startsWith('order-'))
        return message.reply('❌ Not an order ticket.');
      const newName = args.join('-');
      if (!newName) return message.reply('❌ Provide a new name: `!rename new-name`');
      await message.channel.setName(`order-${newName}`);
      await message.reply(`✅ Renamed to order-${newName}`);
    }

    // ----- !points -----
    if (command === '!points') {
      const user = message.mentions.users.first() || message.author;
      const data = points.get(user.id) || { points: 0 };
      const embed = new EmbedBuilder()
        .setTitle(`⭐ ${user.username}'s Points`)
        .setDescription(`**Points:** ${data.points}`)
        .setColor('#ffcc00');
      return message.channel.send({ embeds: [embed] });
    }

    // ----- !staffpoints -----
    if (command === '!staffpoints') {
      if (!message.member.permissions.has(PermissionFlagsBits.Administrator))
        return message.reply('❌ Admin only.');
      const staffRole = message.guild.roles.cache.get(config.staffRoleId);
      if (!staffRole) return message.reply('❌ Staff role not set.');
      const list = [];
      staffRole.members.forEach(m => {
        const data = points.get(m.id) || { points: 0 };
        list.push(`${m.user.username}: ${data.points}`);
      });
      const embed = new EmbedBuilder()
        .setTitle('👥 Staff Points')
        .setDescription(list.join('\n') || 'No points recorded.')
        .setColor('#00aaff');
      return message.channel.send({ embeds: [embed] });
    }

    // ----- !rate -----
    if (command === '!rate') {
      if (!message.member.permissions.has(PermissionFlagsBits.Administrator))
        return message.reply('❌ Admin only.');
      const user = message.mentions.users.first();
      if (!user) return message.reply('❌ Mention a user: `!rate @user <1-5>`');
      const rating = parseInt(args[1]);
      if (!rating || rating < 1 || rating > 5)
        return message.reply('❌ Provide a rating from 1 to 5.');
      const data = points.get(user.id) || { points: 0 };
      data.points += rating;
      points.set(user.id, data);
      await message.reply(`✅ Added ${rating} points to ${user.username}. Total: ${data.points}`);
    }

  } catch (error) {
    console.error('Command error:', error);
    await message.reply('❌ An error occurred while processing the command.').catch(() => {});
  }
});

// ========== Select Menus ==========
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isStringSelectMenu()) return;
  try {
    if (interaction.customId === 'setup_category') {
      config.categoryId = interaction.values[0];
      const cat = interaction.guild.channels.cache.get(config.categoryId);
      await interaction.reply({ content: `✅ Category set: **${cat?.name || 'Unknown'}**`, flags: MessageFlags.Ephemeral });
    }
    if (interaction.customId === 'setup_role') {
      config.staffRoleId = interaction.values[0];
      const role = interaction.guild.roles.cache.get(config.staffRoleId);
      await interaction.reply({ content: `✅ Staff role set: **${role?.name || 'Unknown'}**`, flags: MessageFlags.Ephemeral });
    }
    if (interaction.customId === 'setup_logs') {
      config.logsChannelId = interaction.values[0];
      const ch = interaction.guild.channels.cache.get(config.logsChannelId);
      await interaction.reply({ content: `✅ Logs channel set: **${ch?.name || 'Unknown'}**`, flags: MessageFlags.Ephemeral });
    }
    if (interaction.customId === 'setup_rating') {
      config.ratingChannelId = interaction.values[0];
      const ch = interaction.guild.channels.cache.get(config.ratingChannelId);
      await interaction.reply({ content: `✅ Rating channel set: **${ch?.name || 'Unknown'}**`, flags: MessageFlags.Ephemeral });
    }
  } catch (error) {
    console.error('Select menu error:', error);
    await interaction.reply({ content: '❌ An error occurred.', flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

// ========== Modals ==========
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isModalSubmit()) return;
  try {
    // Setup order ticket modal
    if (interaction.customId === 'setup_order_modal') {
      const title = interaction.fields.getTextInputValue('title');
      const description = interaction.fields.getTextInputValue('description');
      const image = interaction.fields.getTextInputValue('image');
      const color = interaction.fields.getTextInputValue('color');

      if (title) orderTicketSettings.title = title;
      if (description) orderTicketSettings.description = description;
      orderTicketSettings.image = image || null;
      if (color) orderTicketSettings.color = color;

      await interaction.reply({ content: '✅ Order ticket customized successfully.', flags: MessageFlags.Ephemeral });
    }

    // Rating modal (can be triggered from DM or server)
    if (interaction.customId.startsWith('rate_modal_')) {
      const channelId = interaction.customId.replace('rate_modal_', '');
      const rating = parseInt(interaction.fields.getTextInputValue('rating'));
      const feedback = interaction.fields.getTextInputValue('feedback') || 'No feedback.';

      if (isNaN(rating) || rating < 1 || rating > 5) {
        return interaction.reply({ content: '❌ Invalid rating (1-5).', flags: MessageFlags.Ephemeral });
      }

      const user = interaction.user;
      const data = points.get(user.id) || { points: 0 };
      data.points += rating;
      points.set(user.id, data);

      let guild = interaction.guild;
      if (!guild && config.guildId) {
        guild = client.guilds.cache.get(config.guildId);
      }

      if (guild && config.ratingChannelId) {
        const ratingChannel = guild.channels.cache.get(config.ratingChannelId);
        if (ratingChannel) {
          const embed = new EmbedBuilder()
            .setTitle('⭐ New Rating')
            .setDescription(`**User:** ${user}\n**Rating:** ${rating} ⭐\n**Feedback:** ${feedback}`)
            .setColor('#ffcc00')
            .setTimestamp();
          await ratingChannel.send({ embeds: [embed] }).catch(() => {});
        }
      }

      await interaction.reply({
        content: `✅ Thank you! You earned ${rating} points. Total: ${data.points}`,
        flags: MessageFlags.Ephemeral
      });

      if (guild) {
        const channel = guild.channels.cache.get(channelId);
        if (channel) {
          setTimeout(async () => {
            try { await channel.delete(); openTickets.delete(channel.id); } catch (e) {}
          }, 3000);
        }
      }
    }

    // Store product modal
    if (interaction.customId === 'store_modal') {
      const name = interaction.fields.getTextInputValue('name');
      const desc = interaction.fields.getTextInputValue('desc');
      const price = interaction.fields.getTextInputValue('price');
      const image = interaction.fields.getTextInputValue('image');

      const embed = new EmbedBuilder()
        .setTitle(`🛒 ${name}`)
        .setDescription(`${desc}\n\n💰 ${price}`)
        .setColor('#00ff00')
        .setImage(image)
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`buy_${Date.now()}`)
          .setLabel('🛍️ Buy Now')
          .setStyle(ButtonStyle.Success)
      );

      await interaction.channel.send({ embeds: [embed], components: [row] });
      await interaction.reply({ content: '✅ Store panel created.', flags: MessageFlags.Ephemeral });
    }

    // Order modal (customer places order)
    if (interaction.customId.startsWith('order_modal_')) {
      const name = interaction.fields.getTextInputValue('name');
      const email = interaction.fields.getTextInputValue('email');
      const details = interaction.fields.getTextInputValue('details');
      const user = interaction.user;

      if (!config.categoryId) {
        return interaction.reply({ content: '❌ System not set up. Contact admin.', flags: MessageFlags.Ephemeral });
      }

      let guild = interaction.guild;
      if (!guild && config.guildId) {
        guild = client.guilds.cache.get(config.guildId);
      }
      if (!guild) {
        return interaction.reply({ content: '❌ Guild not found.', flags: MessageFlags.Ephemeral });
      }

      const category = guild.channels.cache.get(config.categoryId);
      if (!category) {
        return interaction.reply({ content: '❌ Category not found.', flags: MessageFlags.Ephemeral });
      }

      try {
        const channel = await guild.channels.create({
          name: `order-${user.username}`,
          type: ChannelType.GuildText,
          parent: category.id,
          permissionOverwrites: [
            { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
            { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
            { id: config.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
          ]
        });

        openTickets.set(channel.id, { userId: user.id, type: 'order' });

        const embed = new EmbedBuilder()
          .setTitle(orderTicketSettings.title)
          .setDescription(`${orderTicketSettings.description}\n\n**Customer:** ${user}\n**Name:** ${name}\n**Email:** ${email}\n\n**Order Details:**\n${details}`)
          .setColor(orderTicketSettings.color || '#FF6B00')
          .setTimestamp();
        if (orderTicketSettings.image) embed.setImage(orderTicketSettings.image);

        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('close_ticket').setLabel('🔒 Close').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('accept_order').setLabel('✅ Accept Order').setStyle(ButtonStyle.Success)
        );

        await channel.send({ content: `<@&${config.staffRoleId}>`, embeds: [embed], components: [row] });
        await interaction.reply({ content: `✅ Order ticket created: ${channel}`, flags: MessageFlags.Ephemeral });

        // Log
        if (config.logsChannelId) {
          const logs = guild.channels.cache.get(config.logsChannelId);
          if (logs) {
            const logEmbed = new EmbedBuilder()
              .setTitle('📋 New Order')
              .setDescription(`**Customer:** ${user}\n**Ticket:** ${channel}`)
              .setColor('#FF6B00')
              .setTimestamp();
            await logs.send({ embeds: [logEmbed] }).catch(() => {});
          }
        }
      } catch (error) {
        console.error('Order creation error:', error);
        await interaction.reply({ content: '❌ Error creating order ticket.', flags: MessageFlags.Ephemeral });
      }
    }
  } catch (error) {
    console.error('Modal error:', error);
    await interaction.reply({ content: '❌ An error occurred.', flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

// ========== Buttons ==========
client.on('interactionCreate', async (interaction) => {
  if (!interaction.isButton()) return;
  try {
    // Open setup order modal
    if (interaction.customId === 'open_setup_order_modal') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator))
        return interaction.reply({ content: '❌ Admin only.', flags: MessageFlags.Ephemeral });

      const modal = new ModalBuilder()
        .setCustomId('setup_order_modal')
        .setTitle('🛠️ Customize Order Ticket');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('title')
            .setLabel('Title')
            .setStyle(TextInputStyle.Short)
            .setValue(orderTicketSettings.title)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('description')
            .setLabel('Welcome Message')
            .setStyle(TextInputStyle.Paragraph)
            .setValue(orderTicketSettings.description)
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('image')
            .setLabel('Image URL (leave empty to remove)')
            .setStyle(TextInputStyle.Short)
            .setValue(orderTicketSettings.image || '')
            .setRequired(false)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('color')
            .setLabel('Hex Color (e.g. #FF6B00)')
            .setStyle(TextInputStyle.Short)
            .setValue(orderTicketSettings.color)
            .setRequired(false)
        )
      );
      await interaction.showModal(modal);
    }

    // Open store modal
    if (interaction.customId === 'open_store_modal') {
      if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator))
        return interaction.reply({ content: '❌ Admin only.', flags: MessageFlags.Ephemeral });

      const modal = new ModalBuilder()
        .setCustomId('store_modal')
        .setTitle('🛒 Create Product');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('name').setLabel('Product Name').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('desc').setLabel('Description').setStyle(TextInputStyle.Paragraph).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('price').setLabel('Price').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('image').setLabel('Image URL').setStyle(TextInputStyle.Short).setRequired(true)
        )
      );
      await interaction.showModal(modal);
    }

    // Open rating modal (from DM)
    if (interaction.customId.startsWith('open_rating_')) {
      const channelId = interaction.customId.replace('open_rating_', '');
      const modal = new ModalBuilder()
        .setCustomId(`rate_modal_${channelId}`)
        .setTitle('⭐ Rate Your Experience');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('rating')
            .setLabel('Rating (1-5)')
            .setStyle(TextInputStyle.Short)
            .setPlaceholder('Enter a number 1-5')
            .setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('feedback')
            .setLabel('Feedback (optional)')
            .setStyle(TextInputStyle.Paragraph)
            .setPlaceholder('Share your experience...')
            .setRequired(false)
        )
      );
      await interaction.showModal(modal);
    }

    // Close ticket button
    if (interaction.customId === 'close_ticket') {
      const channel = interaction.channel;
      if (!channel.name.startsWith('order-'))
        return interaction.reply({ content: '❌ Not an order ticket.', flags: MessageFlags.Ephemeral });

      const ticketData = openTickets.get(channel.id);
      if (ticketData) {
        const user = await client.users.fetch(ticketData.userId).catch(() => null);
        if (user) {
          await user.send({
            content: '📝 Please rate your order experience:',
            components: [new ActionRowBuilder().addComponents(
              new ButtonBuilder()
                .setCustomId(`open_rating_${channel.id}`)
                .setLabel('⭐ Rate Now')
                .setStyle(ButtonStyle.Primary)
            )]
          }).catch(() => {});
        }
        await interaction.reply({ content: '🔒 Closing ticket... Rating request sent.', flags: MessageFlags.Ephemeral });
      } else {
        await interaction.reply({ content: '🔒 Closing ticket...', flags: MessageFlags.Ephemeral });
      }

      setTimeout(async () => {
        try { await channel.delete(); openTickets.delete(channel.id); } catch (e) {}
      }, 5000);
    }

    // Accept order button
    if (interaction.customId === 'accept_order') {
      const channel = interaction.channel;
      if (!channel.name.startsWith('order-'))
        return interaction.reply({ content: '❌ Not an order ticket.', flags: MessageFlags.Ephemeral });

      const ticketData = openTickets.get(channel.id);
      if (ticketData) {
        const user = await client.users.fetch(ticketData.userId).catch(() => null);
        if (user) await user.send('✅ Your order has been accepted by staff. You will be contacted soon.').catch(() => {});
      }
      await interaction.reply({
        content: `✅ Order accepted by ${interaction.user}. Please contact the customer.`,
        ephemeral: false
      });
    }

    // Buy button (from store panel)
    if (interaction.customId.startsWith('buy_')) {
      const modal = new ModalBuilder()
        .setCustomId(`order_modal_${interaction.customId}`)
        .setTitle('📝 Place Order');
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('name').setLabel('Your Name').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('email').setLabel('Your Email').setStyle(TextInputStyle.Short).setRequired(true)
        ),
        new ActionRowBuilder().addComponents(
          new TextInputBuilder().setCustomId('details').setLabel('Order Details').setStyle(TextInputStyle.Paragraph).setRequired(true)
        )
      );
      await interaction.showModal(modal);
    }
  } catch (error) {
    console.error('Button error:', error);
    await interaction.reply({ content: '❌ An error occurred.', flags: MessageFlags.Ephemeral }).catch(() => {});
  }
});

// ========== Start bot ==========
client.login(TOKEN).catch(console.error);